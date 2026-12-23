// Test bất biến T42: ghép ngẫu nhiên (cố định hạt giống) nhiều mục mỗi dòng, có trái/phải và tham chiếu. Chỉ dùng dữ liệu giả.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";

const read = (handwritingText) => extractVietYClinicalData({ handwritingText }).boTuChuan;

// Mỗi loại: cách viết và ô kết quả đúng của nó (dùng để kiểm không đổi bên)
const KINDS = [
  { make: (n) => `${101 + n}/${61 + n}`, write: (v) => `Tay trái: ${v}`, side: "T" },
  { make: (n) => `${101 + n}/${61 + n}`, write: (v) => `Tay phải: ${v} mmHg`, side: "P" },
  { make: (n) => `${101 + n}/${61 + n}`, write: (v) => `HA: ${v}` },
  { make: (n) => `${61 + n}`, write: (v) => `Nhịp tim: ${v}` },
  { make: (n) => `${80 + n}%`, write: (v) => `SpO2: ${v}` },
  { make: (n) => (1 + n * 0.3).toFixed(1), write: (v) => `pH nước tiểu: ${v}` },
  { make: (n) => (8 + n * 0.3).toFixed(1), write: (v) => `pH nước bọt: ${v}` },
  { make: (n) => (15 + n * 0.3).toFixed(1), write: (v) => `Glucose: ${v} mmol/L` },
  { make: (n) => (34.1 + n * 0.3).toFixed(1), write: (v) => `Trán: ${v}°C` },
];
const SEPARATORS = [" | ", ", ", " ", "; ", ". ", "\n"];
const FIELDS = ["bpLeft", "bpRight", "bpGeneral", "hrLeft", "hrRight", "hrGeneral", "spo2", "phUrine", "phSaliva"];
const ZONES = ["forehead", "palm", "sole"];

const cells = (bt) => [
  ...FIELDS.map((key) => [key, bt[key]]),
  ...ZONES.map((zone) => [zone, bt.thermals[zone] ? bt.thermals[zone].value.toFixed(1) : ""]),
];
const glucoseValues = (bt) => [bt.glucose?.value, ...bt.glucoseExtra.map((g) => g.value)].filter(Boolean);

describe("T42: bất biến khi nhiều mục cùng dòng", () => {
  test("Ô kết quả chỉ là số đo cũ hoặc số từ dòng không có tham chiếu; không lấy tham chiếu, không đổi bên", () => {
    let seed = 7;
    const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
    const failures = [];
    for (let round = 0; round < 1500; round++) {
      const items = Array.from({ length: 2 + random(4) }, (_, n) => {
        const kind = KINDS[random(KINDS.length)];
        const value = kind.make(n);
        const isRef = random(3) === 0;
        return { value, isRef, side: kind.side, text: `${kind.write(value)}${isRef ? " (tham chiếu)" : ""}` };
      });
      const text = items.reduce((all, item, i) => (i ? `${all}${SEPARATORS[random(SEPARATORS.length)]}${item.text}` : item.text), "");
      const result = read(text);
      // "(target)" cũng là ngoặc ngưỡng nhưng không phải nhãn T42: cho đúng kết quả cách đọc cũ (M0)
      const before = read(text.replaceAll("(tham chiếu)", "(target)"));
      const clean = read(text.split("\n").map((line) => (line.includes("(tham chiếu)") ? "." : line)).join("\n"));
      const refValues = items.filter((i) => i.isRef).map((i) => i.value);
      const measured = items.filter((i) => !i.isRef).map((i) => i.value);
      const beforeCells = Object.fromEntries(cells(before));
      const cleanCells = Object.fromEntries(cells(clean));
      const fail = (why) => failures.push(`${why}: ${JSON.stringify(text)}`);

      for (const [key, value] of cells(result)) {
        if (value && value !== beforeCells[key] && value !== cleanCells[key]) fail(`(a) ${key}=${value}`);
        if (refValues.includes(value)) fail(`(b) ${key}=${value}`);
        const side = key.endsWith("Left") ? "T" : key.endsWith("Right") ? "P" : "";
        const owner = items.find((i) => i.value === value);
        if (side && owner?.side && owner.side !== side && value !== beforeCells[key]) fail(`(c) ${key}=${value}`);
        if (measured.includes(beforeCells[key]) && value !== beforeCells[key]) fail(`(d) ${key} mất ${beforeCells[key]}`);
      }
      for (const value of glucoseValues(result)) if (refValues.includes(value)) fail(`(b) glucose=${value}`);
      for (const value of glucoseValues(before)) {
        if (measured.includes(value) && !glucoseValues(result).includes(value)) fail(`(d) glucose mất ${value}`);
      }
    }
    assert.deepEqual(failures.slice(0, 10), []);
  });
});
