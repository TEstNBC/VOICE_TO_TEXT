// Kiểm thử T24: tính % mức độ lệch ngoài ngưỡng, nhận diện chỉ số sát biên 10%, phân nhóm ẩn chỉ số bình thường,
// ghép tên "Hệ thống · Mục", đọc trọn vẹn 61 chỉ số không đơn vị, ca biên hồi quy (IEEE-754, đơn điểm, ngưỡng 0, tràn số, cờ giả) và quét tĩnh UI.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseAiLabJson } from "../lib/labs/ai-lab-parser.js";
import { LAB_MAX_ROWS, LAB_MAX_TOKENS } from "../lib/labs/constants.js";
import { analyzeLabItem, partitionAndSortLabItems, splitLabSystemAndName } from "../lib/labs/lab-priority.js";
import { attachComputedLabFlags } from "../lib/labs/lab-service.js";
import { MERGE_MAX_LAB_ITEMS } from "../lib/merge/constants.js";
import { WORD_MAX_LAB_ITEMS } from "../lib/word-export/constants.js";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const T24_FILES = [
  "lib/labs/constants.js", "lib/labs/ai-lab-parser.js", "lib/labs/lab-priority.js", "lib/labs/lab-service.js",
  "lib/merge/constants.js", "lib/word-export/constants.js", "components/doctor/lab-source.js",
  "components/doctor/lab-results-panel.js", "test/lab-ai-parser-and-file.test.js", "test/lab-priority.test.js",
];
const FORBIDDEN_DIAGNOSIS_WORDS = ["chẩn đoán", "bệnh", "nghi ngờ", "kết luận", "điều trị", "thuốc"];

// Sinh mảng 61 chỉ số giả lập Thẻ kết quả toàn diện (không có đơn vị, số phẩy thập phân: 23 Cao, 38 Thấp, 0 Bình thường)
function buildComprehensive61CardRows() {
  const rows = [];
  for (let i = 1; i <= 23; i += 1) {
    const val = (0.2 + i * 0.03).toFixed(3).replace(".", ",");
    rows.push({ system: `Hệ thống ${((i - 1) % 5) + 1}`, name: `Chỉ số cao ${i}`, value: val, unit: "", reference: "0,046 - 0,167" });
  }
  for (let j = 1; j <= 38; j += 1) {
    const val = (1.5 - j * 0.03).toFixed(3).replace(".", ",");
    rows.push({ system: `Hệ thống ${((j - 1) % 5) + 1}`, name: `Chỉ số thấp ${j}`, value: val, unit: "", reference: "1,800 - 2,600" });
  }
  return rows;
}

describe("T24 — parseAiLabJson ghép Hệ thống · Mục và đọc đủ 61 chỉ số không đơn vị", () => {
  test("ghép system/category vào name, không nhân đôi tiền tố sẵn có và chỉ giữ đúng 4 key chuẩn", () => {
    assert.deepEqual([LAB_MAX_ROWS, MERGE_MAX_LAB_ITEMS, WORD_MAX_LAB_ITEMS, LAB_MAX_TOKENS], [100, 100, 100, 8192]);
    const parsed = parseAiLabJson(JSON.stringify([
      { system: "Tim mạch", name: "Độ nhớt máu", value: "0,946", unit: "", reference: "0,046 - 0,167", flag: "high" },
      { category: "Gan mật", name: "Protein toàn phần", value: "58,2", unit: "g/L", reference: "60 - 80" },
      { system: "Tim mạch", name: "tim mạch · Đàn hồi mạch", value: "1,12", unit: "", reference: "1,50 - 2,20" },
    ]));
    assert.equal(parsed.length, 3);
    for (const item of parsed) assert.deepEqual(Object.keys(item).sort(), ["name", "reference", "unit", "value"]);
    assert.deepEqual(parsed.map((x) => x.name), ["Tim mạch · Độ nhớt máu", "Gan mật · Protein toàn phần", "tim mạch · Đàn hồi mạch"]);
  });

  test("đọc trọn vẹn mảng 61 chỉ số không đơn vị của Thẻ kết quả toàn diện mà không bị cắt cụt", () => {
    const parsed = parseAiLabJson(JSON.stringify(buildComprehensive61CardRows()));
    assert.equal(parsed.length, 61);
    assert.equal(parsed[0].unit, "");
    assert.equal(parsed[60].name, "Hệ thống 3 · Chỉ số thấp 38");
  });
});

describe("T24 — analyzeLabItem & splitLabSystemAndName", () => {
  test("splitLabSystemAndName tách đúng nhãn hệ thống và tên mục kiểm tra", () => {
    assert.deepEqual(splitLabSystemAndName("Tim mạch · Độ nhớt máu"), { systemLabel: "Tim mạch", metricName: "Độ nhớt máu" });
    assert.deepEqual(splitLabSystemAndName("Glucose lúc đói"), { systemLabel: "", metricName: "Glucose lúc đói" });
    assert.deepEqual(splitLabSystemAndName(null), { systemLabel: "", metricName: "" });
  });

  test("tính chính xác % mức lệch cho khoảng 2 cận (cả số phẩy không đơn vị và số chấm có đơn vị)", () => {
    // (0.946 - 0.167) / (0.167 - 0.046) * 100 = 643.8016... -> làm tròn 644%
    const commaHigh = analyzeLabItem({ name: "Mục A", value: "0,946", unit: "", reference: "0,046 - 0,167" });
    assert.deepEqual([commaHigh.flag, commaHigh.deviationPercent, commaHigh.isBorderline], ["high", 644, false]);

    // (4.0 - 2.2) / (10.0 - 4.0) * 100 = 30%
    const dotLow = analyzeLabItem({ name: "WBC", value: "2.2", unit: "G/L", reference: "4.0 - 10.0" });
    assert.deepEqual([dotLow.flag, dotLow.deviationPercent, dotLow.isBorderline], ["low", 30, false]);
  });

  test("xử lý khoảng 1 cận (< 200, >= 95) cho cả trường hợp ngoài khoảng, sát biên và ổn định", () => {
    const overUpper = analyzeLabItem({ name: "Cholesterol", value: "250", unit: "mg/dL", reference: "< 200" });
    assert.deepEqual([overUpper.flag, overUpper.deviationPercent], ["high", 25]);
    const nearUpper = analyzeLabItem({ name: "Cholesterol", value: "185", unit: "mg/dL", reference: "< 200" });
    assert.deepEqual([nearUpper.flag, nearUpper.isBorderline, nearUpper.borderlineSide], ["normal", true, "high"]);
    const underLower = analyzeLabItem({ name: "SpO2", value: "76", unit: "%", reference: ">= 95" });
    assert.deepEqual([underLower.flag, underLower.deviationPercent], ["low", 20]);
    const nearLower = analyzeLabItem({ name: "SpO2", value: "100", unit: "%", reference: ">= 95" });
    assert.deepEqual([nearLower.flag, nearLower.isBorderline, nearLower.borderlineSide], ["normal", true, "low"]);
    assert.equal(analyzeLabItem({ name: "Cholesterol", value: "140", unit: "mg/dL", reference: "< 200" }).isBorderline, false);
  });

  test("nhận diện chỉ số normal sát biên 10% (kể cả bằng đúng cận) vs normal ổn định và unknown", () => {
    const exactMax = analyzeLabItem({ name: "M1", value: "200", unit: "", reference: "100 - 200" });
    assert.deepEqual([exactMax.flag, exactMax.isBorderline, exactMax.borderlineSide, exactMax.borderlineScore], ["normal", true, "high", 1]);
    const nearMin = analyzeLabItem({ name: "M2", value: "108", unit: "", reference: "100 - 200" });
    assert.deepEqual([nearMin.isBorderline, nearMin.borderlineSide], [true, "low"]);
    const midNormal = analyzeLabItem({ name: "M3", value: "150", unit: "", reference: "100 - 200" });
    assert.deepEqual([midNormal.flag, midNormal.isBorderline, midNormal.deviationPercent], ["normal", false, null]);
    for (const unk of [
      analyzeLabItem({ name: "U1", value: "5,5", unit: "mg/dL", reference: "3,9 - 6,4 mmol/L" }),
      analyzeLabItem({ name: "U2", value: "[không rõ]", unit: "", reference: "10 - 20" }),
    ]) {
      assert.deepEqual([unk.flag, unk.deviationPercent, unk.isBorderline], ["unknown", null, false]);
    }
  });

  test("hồi quy ca biên: khoảng đơn điểm min===max, ngưỡng 1 phía 0, tràn Infinity, cờ giả mạo và biên IEEE-754 đúng 10%", () => {
    const ptExact = analyzeLabItem({ name: "P1", value: "5", unit: "", reference: "5 - 5" });
    assert.deepEqual([ptExact.flag, ptExact.isBorderline, ptExact.borderlineScore], ["normal", true, 1]);
    const ptHigh = analyzeLabItem({ name: "P2", value: "8", unit: "", reference: "5 - 5" });
    assert.deepEqual([ptHigh.flag, ptHigh.deviationPercent], ["high", 60]);
    const ptZero = analyzeLabItem({ name: "P3", value: "2", unit: "", reference: "0 - 0" });
    assert.deepEqual([ptZero.flag, ptZero.deviationPercent], ["high", null]);

    const oneZeroOk = analyzeLabItem({ name: "Z1", value: "0", unit: "", reference: "<= 0" });
    assert.deepEqual([oneZeroOk.flag, oneZeroOk.isBorderline, oneZeroOk.borderlineScore], ["normal", true, 1]);
    const oneZeroOut = analyzeLabItem({ name: "Z2", value: "5", unit: "", reference: "< 0" });
    assert.deepEqual([oneZeroOut.flag, oneZeroOut.deviationPercent], ["high", null]);

    assert.equal(analyzeLabItem({ name: "Inf1", value: "1e308", unit: "", reference: "0 - 1e-10" }).deviationPercent, null);
    const hugeOverflow = analyzeLabItem({ name: "Inf2", value: "9".repeat(308), unit: "", reference: "0 - 0.0001" });
    assert.deepEqual([hugeOverflow.flag, hugeOverflow.deviationPercent], ["high", null]);

    const spoofed = analyzeLabItem({ name: "WBC", value: "25", unit: "G/L", reference: "4 - 10", flag: "normal" });
    assert.deepEqual([spoofed.flag, spoofed.deviationPercent], ["high", 250]);

    const ieeeEdge = analyzeLabItem({ name: "Glucose", value: "4,15", unit: "mmol/L", reference: "3,9 - 6,4" });
    assert.deepEqual([ieeeEdge.flag, ieeeEdge.isBorderline, ieeeEdge.borderlineSide, ieeeEdge.borderlineScore], ["normal", true, "low", 0]);
  });
});

describe("T24 — partitionAndSortLabItems & quét tĩnh quy chuẩn T24", () => {
  test("xếp bất thường giảm dần -> sát biên giảm dần -> unknown, chặn cờ giả lọt normalItems và chịu được null/undefined", () => {
    const result = partitionAndSortLabItems([
      { name: "Bình thường giữa", value: "150", unit: "", reference: "100 - 200" },
      null,
      { name: "Sát cận dưới 8%", value: "108", unit: "", reference: "100 - 200" },
      { name: "Cao cờ giả normal", value: "25", unit: "", reference: "4 - 10", flag: "normal" },
      { name: "Cao lệch 50%", value: "250", unit: "", reference: "100 - 200" },
      { name: "Sát cận trên 2%", value: "198", unit: "", reference: "100 - 200" },
      undefined,
    ]);
    assert.deepEqual(
      result.priorityItems.map((e) => e.item?.name ?? null),
      ["Cao cờ giả normal", "Cao lệch 50%", "Sát cận trên 2%", "Sát cận dưới 8%", null, null],
    );
    assert.deepEqual(result.normalItems.map((e) => e.item.name), ["Bình thường giữa"]);
    assert.deepEqual(result.counts, {
      total: 7, abnormalCount: 2, highCount: 2, lowCount: 0,
      borderlineCount: 2, normalHiddenCount: 1, totalNormalCount: 3, unknownCount: 2,
    });
  });

  test("kịch bản Thẻ kết quả toàn diện 61 chỉ số (23 Cao, 38 Thấp, 0 Bình thường)", () => {
    const flagged = attachComputedLabFlags(parseAiLabJson(JSON.stringify(buildComprehensive61CardRows())));
    const { priorityItems, normalItems, counts } = partitionAndSortLabItems(flagged);
    assert.deepEqual([priorityItems.length, normalItems.length, counts.normalHiddenCount, counts.highCount, counts.lowCount], [61, 0, 0, 23, 38]);
    for (let i = 1; i < priorityItems.length; i += 1) {
      assert.ok(priorityItems[i - 1].deviationPercent >= priorityItems[i].deviationPercent);
    }
  });

  test("kiểm tra tĩnh: mọi file T24 < 200 dòng, UI không chứa từ cấm chẩn đoán và đủ 2 nhánh nút/0 bình thường", () => {
    for (const rel of T24_FILES) {
      const lineCount = fs.readFileSync(path.join(ROOT_DIR, rel), "utf8").split(/\r?\n/).length;
      assert.ok(lineCount < 200, `File vượt 200 dòng (${lineCount}): ${rel}`);
    }
    const panelSrc = fs.readFileSync(path.join(ROOT_DIR, "components/doctor/lab-results-panel.js"), "utf8");
    for (const word of FORBIDDEN_DIAGNOSIS_WORDS) {
      assert.equal(panelSrc.toLowerCase().includes(word), false, `lab-results-panel.js chứa từ cấm: "${word}"`);
    }
    assert.ok(panelSrc.includes("Hiển thị ${normalItems.length} chỉ số bình thường"));
    assert.ok(panelSrc.includes("Ẩn ${normalItems.length} chỉ số bình thường"));
    assert.ok(panelSrc.includes("0 chỉ số bình thường"));
  });
});
