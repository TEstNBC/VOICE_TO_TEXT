// Kiểm thử đơn vị cho bộ phân tích số, chuẩn hóa đơn vị, tách khoảng tham chiếu và xếp cờ chỉ số xét nghiệm thuần JS.
// Phủ đầy đủ biên (bằng cận là normal), dấu phẩy/chấm, ký hiệu gạch, chuẩn hóa đơn vị, đầu vào rác và đối chiếu SAMPLE_CASES.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { parseLabNumber } from "../lib/labs/number-parser.js";
import {
  classifyLabValue,
  normalizeUnit,
  parseReferenceRange,
} from "../lib/labs/reference-range.js";
import { SAMPLE_CASES } from "../lib/sample-cases.js";

describe("parseLabNumber", () => {
  test("phân tích đúng số nguyên và số thập phân dùng dấu phẩy hoặc dấu chấm", () => {
    assert.equal(parseLabNumber("5,3"), 5.3);
    assert.equal(parseLabNumber("5.3"), 5.3);
    assert.equal(parseLabNumber("  126 "), 126);
    assert.equal(parseLabNumber("0"), 0);
    assert.equal(parseLabNumber("0,95"), 0.95);
    assert.equal(parseLabNumber(4.5), 4.5);
    assert.equal(parseLabNumber(0), 0);
  });

  test("trả null cho chuỗi có cả chấm lẫn phẩy, nhiều dấu phân cách hoặc số âm", () => {
    assert.equal(parseLabNumber("1.234,5"), null);
    assert.equal(parseLabNumber("1,234.5"), null);
    assert.equal(parseLabNumber("1.234.567"), null);
    assert.equal(parseLabNumber("1,2,3"), null);
    assert.equal(parseLabNumber("-3"), null);
    assert.equal(parseLabNumber(-3), null);
  });

  test("trả null cho chuỗi có dấu so sánh, chữ cái hoặc kiểu dữ liệu không hợp lệ", () => {
    assert.equal(parseLabNumber("<0,5"), null);
    assert.equal(parseLabNumber(">10"), null);
    assert.equal(parseLabNumber(""), null);
    assert.equal(parseLabNumber("   "), null);
    assert.equal(parseLabNumber("abc"), null);
    assert.equal(parseLabNumber(null), null);
    assert.equal(parseLabNumber(undefined), null);
    assert.equal(parseLabNumber({}), null);
    assert.equal(parseLabNumber(Number.NaN), null);
    assert.equal(parseLabNumber(Number.POSITIVE_INFINITY), null);
  });
});

describe("normalizeUnit", () => {
  test("chuẩn hóa khoảng trắng, chữ hoa/thường và ký tự micro µ/μ thành u", () => {
    assert.equal(normalizeUnit("mmol/L"), "mmol/l");
    assert.equal(normalizeUnit("mmol / L"), "mmol/l");
    assert.equal(normalizeUnit("µmol/L"), "umol/l");
    assert.equal(normalizeUnit("μmol/L"), "umol/l");
    assert.equal(normalizeUnit("\u039cmol/L"), "umol/l");
    assert.equal(normalizeUnit("umol/L"), "umol/l");
  });

  test("không tự quy đổi hệ đơn vị và trả chuỗi rỗng khi thiếu đầu vào hợp lệ", () => {
    assert.notEqual(normalizeUnit("mg/dL"), normalizeUnit("mmol/L"));
    assert.notEqual(normalizeUnit("g/L"), normalizeUnit("g/dL"));
    assert.equal(normalizeUnit(""), "");
    assert.equal(normalizeUnit(null), "");
    assert.equal(normalizeUnit(undefined), "");
  });
});

describe("parseReferenceRange", () => {
  test("tách đúng khoảng min–max với đủ 5 ký hiệu ngăn cách -, –, —, ~, đến", () => {
    assert.deepEqual(parseReferenceRange("3.9 - 6.4"), {
      min: 3.9,
      max: 6.4,
      unit: "",
    });
    assert.deepEqual(parseReferenceRange("3,9–6,4"), {
      min: 3.9,
      max: 6.4,
      unit: "",
    });
    assert.deepEqual(parseReferenceRange("3,9 — 6,4"), {
      min: 3.9,
      max: 6.4,
      unit: "",
    });
    assert.deepEqual(parseReferenceRange("3,9 ~ 6,4"), {
      min: 3.9,
      max: 6.4,
      unit: "",
    });
    assert.deepEqual(parseReferenceRange("3,9 đến 6,4"), {
      min: 3.9,
      max: 6.4,
      unit: "",
    });
    assert.deepEqual(parseReferenceRange("3,9 \u2212 6,4"), {
      min: 3.9,
      max: 6.4,
      unit: "",
    });
    assert.deepEqual(parseReferenceRange("3,9 \u2011 6,4"), {
      min: 3.9,
      max: 6.4,
      unit: "",
    });
  });

  test("tách đúng đơn vị ở đuôi khoảng và các dạng toán tử <, ≤, <=, >, ≥, >=", () => {
    assert.deepEqual(parseReferenceRange("3,9–6,4 mmol/L"), {
      min: 3.9,
      max: 6.4,
      unit: "mmol/L",
    });
    assert.deepEqual(parseReferenceRange("2 - 15 mm/1h"), {
      min: 2,
      max: 15,
      unit: "mm/1h",
    });
    assert.deepEqual(parseReferenceRange(">= 60 mL/phút/1,73m2"), {
      min: 60,
      max: null,
      unit: "mL/phút/1,73m2",
    });
    assert.deepEqual(parseReferenceRange("< 5,0"), {
      min: null,
      max: 5,
      unit: "",
    });
    assert.deepEqual(parseReferenceRange("≤ 5"), {
      min: null,
      max: 5,
      unit: "",
    });
    assert.deepEqual(parseReferenceRange("<= 5,0 mg/L"), {
      min: null,
      max: 5,
      unit: "mg/L",
    });
    assert.deepEqual(parseReferenceRange("> 1,0"), {
      min: 1,
      max: null,
      unit: "",
    });
    assert.deepEqual(parseReferenceRange("≥ 40"), {
      min: 40,
      max: null,
      unit: "",
    });
    assert.deepEqual(parseReferenceRange(">= 40 U/L"), {
      min: 40,
      max: null,
      unit: "U/L",
    });
  });

  test("từ chối khoảng ngược, chuỗi hỏng 3 số như 10-4-2 hoặc chuỗi không hợp lệ", () => {
    assert.equal(parseReferenceRange("10–4"), null);
    assert.equal(parseReferenceRange("10-4-2"), null);
    assert.equal(parseReferenceRange("4-10-20"), null);
    assert.equal(parseReferenceRange("4-10 20"), null);
    assert.equal(parseReferenceRange("< 5,0 - 10"), null);
    assert.equal(parseReferenceRange("130 - 170 (Nam); 120 - 160 (Nữ)"), null);
    assert.equal(parseReferenceRange("130 - 170 (Nam) 120 đến 160 (Nữ)"), null);
    assert.equal(parseReferenceRange("Âm tính"), null);
    assert.equal(parseReferenceRange(""), null);
    assert.equal(parseReferenceRange(null), null);
  });
});

describe("classifyLabValue", () => {
  test("áp dụng quy tắc bằng cận là normal cho khoảng hai cận 4,0–10,0", () => {
    assert.equal(
      classifyLabValue({ value: "4,0", unit: "G/L", reference: "4,0–10,0" }),
      "normal"
    );
    assert.equal(
      classifyLabValue({ value: "10,0", unit: "G/L", reference: "4,0–10,0" }),
      "normal"
    );
    assert.equal(
      classifyLabValue({ value: "3,99", unit: "G/L", reference: "4,0–10,0" }),
      "low"
    );
    assert.equal(
      classifyLabValue({ value: "10,01", unit: "G/L", reference: "4,0–10,0" }),
      "high"
    );
  });

  test("áp dụng quy tắc bằng cận là normal cho <5,0, ≤5 và <=5,0", () => {
    assert.equal(
      classifyLabValue({ value: "5,0", unit: "mg/L", reference: "<5,0" }),
      "normal"
    );
    assert.equal(
      classifyLabValue({ value: "5,1", unit: "mg/L", reference: "<5,0" }),
      "high"
    );
    assert.equal(
      classifyLabValue({ value: "5", unit: "mg/L", reference: "≤5" }),
      "normal"
    );
    assert.equal(
      classifyLabValue({ value: "5,01", unit: "mg/L", reference: "<= 5,0 mg/L" }),
      "high"
    );
  });

  test("áp dụng quy tắc bằng cận là normal cho >1,0, ≥40 và >=40", () => {
    assert.equal(
      classifyLabValue({ value: "1,0", unit: "mmol/L", reference: ">1,0" }),
      "normal"
    );
    assert.equal(
      classifyLabValue({ value: "0,99", unit: "mmol/L", reference: ">1,0" }),
      "low"
    );
    assert.equal(
      classifyLabValue({ value: "40", unit: "U/L", reference: "≥40" }),
      "normal"
    );
    assert.equal(
      classifyLabValue({ value: "39,9", unit: "U/L", reference: ">= 40 U/L" }),
      "low"
    );
  });

  test("chấp nhận dấu thập phân chấm và phẩy lẫn giữa giá trị đo và khoảng tham chiếu", () => {
    assert.equal(
      classifyLabValue({ value: "5.3", unit: "mmol/L", reference: "3,9–6,4" }),
      "normal"
    );
    assert.equal(
      classifyLabValue({ value: "6,5", unit: "mmol/L", reference: "3.9 - 6.4" }),
      "high"
    );
  });

  test("khớp đơn vị khi chỉ khác hoa/thường, khoảng trắng hoặc ký tự µ/μ/u", () => {
    assert.equal(
      classifyLabValue({
        value: "5,5",
        unit: "mmol/l",
        reference: "3,9–6,4 mmol/L",
      }),
      "normal"
    );
    assert.equal(
      classifyLabValue({
        value: "110",
        unit: "µmol/L",
        reference: "62–106 umol/L",
      }),
      "high"
    );
    assert.equal(
      classifyLabValue({
        value: "60",
        unit: "μmol/L",
        reference: "62–106",
        referenceUnit: "µmol / L",
      }),
      "low"
    );
  });

  test("trả unknown khi lệch hệ đơn vị như mg/dL vs mmol/L hoặc g/L vs g/dL", () => {
    assert.equal(
      classifyLabValue({
        value: "95",
        unit: "mg/dL",
        reference: "3,9–6,4 mmol/L",
      }),
      "unknown"
    );
    assert.equal(
      classifyLabValue({
        value: "126",
        unit: "g/L",
        reference: "13–17",
        referenceUnit: "g/dL",
      }),
      "unknown"
    );
  });

  test("trả unknown khi khoảng tham chiếu có đơn vị nhưng giá trị đo thiếu đơn vị", () => {
    assert.equal(
      classifyLabValue({
        value: "5,3",
        unit: "",
        reference: "3,9–6,4 mmol/L",
      }),
      "unknown"
    );
    assert.equal(
      classifyLabValue({
        value: "5,3",
        reference: "3,9–6,4",
        referenceUnit: "mmol/L",
      }),
      "unknown"
    );
  });

  test("trả unknown khi giá trị đo mơ hồ hoặc có dấu <, >, số âm, phân tách hàng nghìn", () => {
    assert.equal(
      classifyLabValue({ value: "1.234,5", unit: "U/L", reference: "0–500" }),
      "unknown"
    );
    assert.equal(
      classifyLabValue({ value: "-3", unit: "U/L", reference: "0–40" }),
      "unknown"
    );
    assert.equal(
      classifyLabValue({ value: "<0,5", unit: "mg/L", reference: "<5,0" }),
      "unknown"
    );
    assert.equal(
      classifyLabValue({ value: "[không rõ]", unit: "mg/L", reference: "<5,0" }),
      "unknown"
    );
  });

  test("trả unknown và không bao giờ throw với đầu vào rác, khoảng ngược hoặc null/undefined", () => {
    assert.equal(
      classifyLabValue({ value: "5", unit: "G/L", reference: "10–4" }),
      "unknown"
    );
    assert.equal(
      classifyLabValue({ value: "5", unit: "G/L", reference: "10-4-2" }),
      "unknown"
    );
    assert.equal(classifyLabValue(null), "unknown");
    assert.equal(classifyLabValue(undefined), "unknown");
    assert.equal(classifyLabValue({}), "unknown");
    assert.equal(classifyLabValue("invalid"), "unknown");
    assert.equal(classifyLabValue(123), "unknown");
    assert.equal(
      classifyLabValue({ value: {}, unit: [], reference: 42 }),
      "unknown"
    );
  });

  test("tính lại toàn bộ 15 chỉ số trong SAMPLE_CASES khớp 100% với cờ mẫu hiện có", () => {
    let checkedCount = 0;
    for (const sampleCase of SAMPLE_CASES) {
      for (const lab of sampleCase.sampleSources.labs) {
        const computed = classifyLabValue({
          value: lab.value,
          unit: lab.unit,
          reference: lab.reference,
        });
        assert.equal(
          computed,
          lab.flag,
          `Lệch cờ tại ${sampleCase.id} - ${lab.name}`
        );
        checkedCount += 1;
      }
    }
    assert.equal(checkedCount, 15);
  });
});
