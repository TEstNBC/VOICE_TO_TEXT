// T52a sau soát: dấu che số cũ không lộ ra kết quả; chất khác sau số đích không thành đường huyết; PR có ngoặc; nhãn không là tên người.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";
import { extractUncertainOcrItems } from "../lib/ocr/uncertain-markers.js";

const read = (text) => extractVietYClinicalData({ handwritingText: text }).boTuChuan;
const glucose = (text) => {
  const b = read(text);
  return [b.glucose?.value ?? "", b.glucose?.context ?? "", b.glucoseExtra.map((e) => e.value).join(";")];
};
const rows = (text) => read(text).piMeridians.map((m) => [m.left.display, m.right.display, m.prLeft, m.prRight]);

describe("T52a ghi chú giữ nguyên văn, không lộ dấu che", () => {
  const cases = [
    ["Đường huyết (đích 6,0): 8,4 mmol/L", ["8,4", "đích 6,0", ""]],
    ["Đường huyết 8,4 mmol/L đói (đích 6,0)", ["8,4", "đích 6,0", ""]],
    ["Glucose (lần trước 9,0): 8,4 mmol/L", ["8,4", "lần trước 9,0", ""]],
    ["Đường huyết sau ăn (lần trước 12,0) 11,0 mmol/L", ["11,0", "lần trước 12,0", ""]],
    ["Đường huyết (mục tiêu 6,0): 8,4 mmol/L", ["8,4", "", ""]],
    ["Glucose (hôm qua 11,2) 8,4 mmol/L", ["8,4", "hôm qua 11,2", ""]],
    ["Đường huyết (đích 4,4 - 7,2): 8,4 mmol/L", ["8,4", "đích 4,4 - 7,2", ""]],
  ];
  for (const [text, expected] of cases) test(text, () => assert.deepEqual(glucose(text), expected));

  test("quét mọi ô chữ của kết quả và bản nháp", () => {
    const texts = [
      ...cases.map(([text]) => text),
      "Cơ tim: PI Trái 3,45 (đích 4,0) / Phải 9,05 | Sóng: đều (lần trước 3)",
      "- Tay: Cơ tim: PI Trái 3,45 (lần trước 4,0) / Phải 9,05",
      "- Đầu: 36,6°C (đích 36,8) | Tay: 36,2°C (lần trước 35,9)",
      "Trán: 36,6°C (hôm qua 38,5)",
      "Mạch: phù, nhịp tim lần trước 90",
      "Bộ mạch: huyền, hôm qua nhịp tim 90, SpO2 đích 95%",
      "Đường huyết đích (tham chiếu): 6,0 mmol/L, lần trước 9,0",
      "Glucose huyết: 8,4 mmol/L (tham chiếu 3,9-6,4), đích 6,0",
      "Ưu tiên xử lý: theo dõi đường huyết, lần trước 9,0",
      "Quý BN quan tâm: đường huyết hôm qua 11",
      "Đường huyết 8,4 mmol/L, hôm qua 2 viên",
    ];
    for (const text of texts) {
      for (const input of [{ handwritingText: text }, { speechText: text }, { doctorNote: text }]) {
        assert.doesNotMatch(JSON.stringify(extractVietYClinicalData(input)), /[‹›\uE000-\uF8FF]/u, text);
        assert.doesNotMatch(JSON.stringify(composeVietYDraft(input)), /[‹›\uE000-\uF8FF]/u, text);
      }
    }
  });
});

describe("T52a sau số đã che chỉ nhận số của đường huyết", () => {
  const blank = [
    "Đường huyết đích 6,0 mmol/L, kali 4,1 mmol/L", "Đường huyết đích 6,0 mmol/L, magie 0,9 mmol/L",
    "Đường huyết đích 6,0 mmol/L, clo 101 mmol/L", "Đường huyết lần trước 9,0 mmol/L, natri 138 mmol/L",
    "Glucose đích 6,0 mmol/L, canxi 2,2 mmol/L", "Đường huyết đích 6,0 mmol/L, phosphat 1,1 mmol/L",
    "Đường huyết hôm qua 11,2 mmol/L, lactat 2,4 mmol/L", "Đường huyết đích 6,0 mmol/L | kali 4,1 mmol/L",
    "Đường huyết đích 6,0 mmol/L. Kali 4,1 mmol/L", "Đường huyết đích 6,0 mmol/L, ceton 0,6 mmol/L",
  ];
  for (const text of blank) test(text, () => assert.deepEqual(glucose(text), ["", "", ""]));
  const kept = [
    "Đường huyết đích 6,0 mmol/L, hiện 8,4 mmol/L", "Đường huyết đích 6,0 mmol/L, hiện tại 8,4 mmol/L",
    "Đường huyết đích 6,0 mmol/L, nay còn 8,4 mmol/L", "Đường huyết đích 6,0 mmol/L, hôm nay đo được là 8,4 mmol/L",
    "Đường huyết đích 6,0 mmol/L, Glucose: 8,4 mmol/L", "Lần khám trước glucose 9,0, lần này 8,4 mmol/L", "Đường huyết lần trước 9,0 mmol/L, đường huyết hiện tại là 8,4 mmol/L",
  ];
  for (const text of kept) test(text, () => assert.equal(glucose(text)[0], "8,4"));
});

describe("T52a PI / PR có ngoặc", () => {
  const pi = "Cơ tim: PI Trái 3,45 / Phải 9,05 | ";
  const cases = [
    ["Cơ tim: PI Trái 3,45 | Phải 9,05 | PR Trái 80 (đích) / Phải 82", ["3,45", "9,05", "", "82"]],
    [`${pi}PR Trái 80 (lần trước) / Phải 82`, ["3,45", "9,05", "", "82"]],
    [`${pi}PR Trái 80 (hôm qua) / Phải 82`, ["3,45", "9,05", "", "82"]],
    [`${pi}PR Trái 80 (mục tiêu) / Phải 82`, ["3,45", "9,05", "", "82"]],
    [`${pi}PR Trái 80 / Phải 82 (lần trước)`, ["3,45", "9,05", "80", ""]],
    [`${pi}PR Trái 80 (nhanh) / Phải 82 (đích 75)`, ["3,45", "9,05", "80", "82"]],
    ["Cơ tim: PI Trái(3,45) / Phải 9,05", ["", "9,05", "", ""]],
    ["Cơ tim: PI Trái: (đích 4,0) / Phải: 9,05", ["", "9,05", "", ""]],
    ["Cơ tim: PI Trái 3,45 (mục tiêu) / Phải 9,05", ["", "9,05", "", ""]],
  ];
  for (const [text, expected] of cases) test(text, () => assert.deepEqual(rows(text), [expected]));

  test("ô trái chỉ có ngoặc thì bản nháp ghi (trống)", () => {
    assert.match(composeVietYDraft({ handwritingText: "Cơ tim: PI Trái: (đích 4,0) / Phải: 9,05" }), /PI\(T\): \(trống\) \| PI\(P\): 9,05/);
  });
});

describe("T52a nhãn phụ lục chỉ nhận tên đã biết", () => {
  const cases = [
    ["Mạch: 80, Lê Thu: [09?]", ["Mạch"]],
    ["Nhiệt độ: 36,5; Trần Văn An: [36?]", ["Nhiệt độ"]],
    ["HA T: 120/80, mạch: [84?]; HA P: 130/80, mạch: [86?]", ["HA T · mạch", "HA P · mạch"]],
    ["Lê Thu: 1 | Nhịp tim: [84?]", ["Nhịp tim"]],
    ["Cơ tim | PI Trái 3,4 | PR Phải: [80?]", ["Cơ tim · PR Phải"]],
  ];
  for (const [text, expected] of cases) test(text, () => assert.deepEqual(extractUncertainOcrItems(text).map((i) => i.contextLabel), expected));
});
