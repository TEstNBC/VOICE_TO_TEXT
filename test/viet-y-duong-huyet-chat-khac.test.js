// T59: đường huyết không nhận nhầm chất khác đứng sau số, không nhận số mơ hồ thời điểm, giữ đúng nhãn số mới.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";

const glucoseFull = (text) => {
  const g = extractVietYClinicalData({ handwritingText: text }).boTuChuan.glucose;
  return g ? { value: g.value, context: g.context, isPostprandial: g.isPostprandial } : null;
};

describe("T59 chất khác đứng sau số không phải đường huyết", () => {
  const blank = [
    "Đường huyết đích 6,0, đo lại 4,1 mmol/L kali",
    "Đường huyết đích 6,0, tái khám 4,1 mmol/L (kali)",
    "Đường huyết: 4,1 mmol/L kali",
    "Đường huyết: 4,1 mmol/L (kali)",
    "Đường huyết: 138 mmol/L natri",
    "Đường huyết: 101 mmol/L (clo)",
    "Đường huyết đích 6,0, đo lại 2,2 mmol/L canxi",
    "Đường huyết đích 6,0, đo lại 0,9 mmol/L (magie)",
    "Đường huyết: 0,6 mmol/L ceton",
    "Đường huyết: 2,4 mmol/L lactat",
    "Đường huyết: 5,5 mmol/L ure",
    "Đường huyết: 92 mmol/L creatinin",
    "Đường huyết: 5,2 mmol/L cholesterol",
    "Đường huyết: 1,8 mmol/L triglycerid",
    "Đường huyết: 6,5 mmol/L HbA1c",
  ];
  for (const text of blank) {
    test(text, () => assert.equal(glucoseFull(text), null));
  }

  test("có dấu ngăn cách trước tên chất khác vẫn giữ số đường huyết", () => {
    assert.deepEqual(glucoseFull("Đường huyết 8,4 mmol/L, kali 4,1 mmol/L"), {
      value: "8,4", context: "", isPostprandial: false,
    });
    assert.deepEqual(glucoseFull("Đường huyết 8,4 mmol/L; natri 138 mmol/L"), {
      value: "8,4", context: "", isPostprandial: false,
    });
    assert.deepEqual(glucoseFull("Đường huyết 8,4 mmol/L (HbA1c 6,5%)"), {
      value: "8,4", context: "", isPostprandial: false,
    });
  });
});

describe("T59 mơ hồ thời điểm để trống và nhãn số mới", () => {
  const cases = [
    ["Đường huyết lần trước buổi sáng 9,0, buổi chiều 11,0 mmol/L", null],
    ["Đường huyết sáng qua 9,0, buổi chiều 11,0 mmol/L", null],
    ["Đường huyết hôm qua 9,0, 10h sáng 11,0 mmol/L", null],
    ["Đường huyết hôm qua 9,0, đói 11,0 mmol/L", { value: "11,0", context: "đói", isPostprandial: false }],
    ["Đường huyết lần trước 12,0 sau ăn: đói 8,4 mmol/L", { value: "8,4", context: "đói", isPostprandial: false }],
    ["Đường huyết sau ăn (lần trước 12,0) 11,0 mmol/L", { value: "11,0", context: "sau ăn", isPostprandial: true }],
    ["Đường huyết hôm qua 9,0, hôm nay 10h sáng 8,4 mmol/L", { value: "8,4", context: "", isPostprandial: false }],
    ["Đường huyết sáng qua 9,0, buổi chiều nay 8,4 mmol/L", { value: "8,4", context: "", isPostprandial: false }],
  ];
  for (const [text, expected] of cases) {
    test(text, () => assert.deepEqual(glucoseFull(text), expected));
  }
});

describe("T59 chuỗi lặp dài không làm chậm regex", () => {
  test("lặp cụm chen kết bằng chất khác sau số xong dưới 1 giây", { timeout: 5000 }, () => {
    const started = Date.now();
    const longText = `Đường huyết đích 6,0, ${"hôm nay 10h sáng đo lại tái khám ".repeat(300)}4,1 mmol/L kali`;
    assert.equal(glucoseFull(longText), null);
    assert.ok(Date.now() - started < 1000);
  });
});
