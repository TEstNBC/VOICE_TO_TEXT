// Test T35a: glucose hai giá trị (đói / sau ăn) và đơn vị mg/dL. Chỉ dùng dữ liệu giả.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";

const read = (handwritingText) => extractVietYClinicalData({ handwritingText }).boTuChuan;
const gluLine = (handwritingText) =>
  composeVietYDraft({ caseRecord: { id: "CA-001" }, handwritingText })
    .split("\n")
    .find((line) => line.startsWith("  Glucose huyết:"))
    .trim();

describe("T35a: glucose hai giá trị và mg/dL", () => {
  test("Một giá trị: giữ như cũ, không có giá trị phụ", () => {
    const bt = read("Glucose huyết: 6.4 mmol/L");
    assert.deepEqual(bt.glucose, { value: "6.4", unit: "mmol/L", context: "", isPostprandial: false });
    assert.deepEqual(bt.glucoseExtra, []);
    assert.equal(gluLine("Glucose huyết: 6.4 mmol/L"), "Glucose huyết: 6.4 mmol/L");
  });

  test("Hai giá trị đói / sau ăn 2h", () => {
    const text = "Glucose đói: 6.4 mmol/L, sau ăn 2h: 8.9 mmol/L";
    const bt = read(text);
    assert.equal(bt.glucose.value, "6.4");
    assert.equal(bt.glucose.isPostprandial, false);
    assert.deepEqual(bt.glucoseExtra, [{ label: "sau ăn 2h", value: "8.9", unit: "mmol/L" }]);
    assert.equal(gluLine(text), "Glucose huyết: 6.4 mmol/L (đói); 8.9 mmol/L (sau ăn 2h)");
  });

  test("mg/dL ngăn bằng '|': giữ đơn vị gốc và có ghi chú chưa quy đổi", () => {
    const text = "Đường huyết 110 mg/dL (đói) | 160 mg/dL (sau ăn)";
    assert.deepEqual(read(text).glucoseExtra, [{ label: "sau ăn", value: "160", unit: "mg/dL" }]);
    assert.equal(gluLine(text), "Glucose huyết: 110 mg/dL (đói); 160 mg/dL (sau ăn) (mg/dL, chưa quy đổi)");
  });

  test("Dấu phẩy thập phân, không nhãn thì label rỗng", () => {
    const bt = read("Glucose: 6,4 mmol/L / 8,9 mmol/L");
    assert.deepEqual(bt.glucoseExtra, [{ label: "", value: "8,9", unit: "mmol/L" }]);
  });

  test("Tối đa 3 giá trị phụ", () => {
    const bt = read("Glucose: 6 mmol/L, 7 mmol/L, 8 mmol/L, 9 mmol/L, 10 mmol/L");
    assert.deepEqual(bt.glucoseExtra.map((g) => g.value), ["7", "8", "9"]);
  });

  test("Số tham chiếu và chỉ số khác không lọt vào glucoseExtra", () => {
    for (const tail of [
      " (Tham chiếu: 3.9 - 6.4 mmol/L)",
      ", tham chiếu 6.1 mmol/L",
      ", 3.9 - 6.4 mmol/L",
      ", sau ăn: 3.9 - 7.8",
      ", sau ăn: <7.8 mmol/L",
      " | chuẩn sau ăn 7.8 mmol/L",
      ", Cholesterol: 5.2 mmol/L",
      " | 36.5°C",
    ]) {
      assert.deepEqual(read(`Glucose: 6.4 mmol/L${tail}`).glucoseExtra, [], tail);
    }
  });

  test("Giá trị phụ kèm chú thích tham chiếu bị loại", () => {
    for (const tail of [
      ", sau ăn: 7.8 mmol/L (tham chiếu)",
      " | 7.8 mmol/L (WHO)",
      ", sau ăn: 7.8 mmol/L là bình thường",
    ]) {
      assert.deepEqual(read(`Glucose: 6.4 mmol/L${tail}`).glucoseExtra, [], tail);
    }
  });

  test("Ngày, huyết áp, giờ và số thiếu đơn vị sau '|' không thành giá trị phụ", () => {
    for (const tail of [", đói: 12/12/2026", ", sau ăn: 12/12", ", đói: 120/80", ", sau ăn: 7:30", " | 5.2", " | đói: 5.2"]) {
      assert.deepEqual(read(`Glucose: 6.4 mmol/L${tail}`).glucoseExtra, [], tail);
    }
  });

  test("Nhãn trong ngoặc: không cảnh báo sau ăn cho giá trị đói", () => {
    for (const sep of [", ", " - "]) {
      const text = `Glucose (đói): 6.4 mmol/L${sep}(sau ăn): 8.9 mmol/L`;
      assert.equal(read(text).glucose.isPostprandial, false, text);
      assert.equal(gluLine(text), "Glucose huyết: 6.4 mmol/L (đói); 8.9 mmol/L (sau ăn)", text);
    }
  });

  test("Nhãn 'sau ăn sáng'", () => {
    const text = "Glucose đói: 6.4 mmol/L, sau ăn sáng: 8.9 mmol/L";
    assert.equal(gluLine(text), "Glucose huyết: 6.4 mmol/L (đói); 8.9 mmol/L (sau ăn sáng)");
  });

  test("Ngoặc tham chiếu đứng trước hoặc ngay sau giá trị đầu vẫn đọc được giá trị phụ", () => {
    for (const text of [
      "Glucose (BT: 3.9 - 6.4) đói: 6.4 mmol/L, sau ăn: 8.9 mmol/L",
      "Glucose đói: 6.4 mmol/L (BT: 3.9 - 6.4), sau ăn: 8.9 mmol/L",
    ]) {
      assert.deepEqual(read(text).glucoseExtra, [{ label: "sau ăn", value: "8.9", unit: "mmol/L" }], text);
    }
  });

  test("Rất nhiều dấu cách không làm chậm", () => {
    const start = performance.now();
    read(`Glucose${" ".repeat(10000)}`);
    assert.ok(performance.now() - start < 1000);
  });

  test("Giá trị kèm tên chất khác bị loại", () => {
    for (const name of ["Cholesterol", "Triglycerid", "HbA1c", "LDL", "HDL", "Ure", "Creatinin", "Acid uric"]) {
      assert.deepEqual(read(`Glucose: 6.4 mmol/L, 5.2 mmol/L ${name}`).glucoseExtra, [], name);
    }
  });

  test("Chất khác viết kiểu khác hoặc chữ lạ sau số không nhãn thì bỏ", () => {
    for (const name of ["Triglycerides", "Urea", "TG", "mỡ máu", "Kali"]) {
      assert.deepEqual(read(`Glucose: 6.4 mmol/L, 5.2 mmol/L ${name}`).glucoseExtra, [], name);
    }
  });

  test("Ngoặc (HbA1c) sau giá trị phụ: không thành nhãn của glucose", () => {
    const text = "Glucose: 6.4 mmol/L / 5.2 mmol/L (HbA1c)";
    assert.deepEqual(read(text).glucoseExtra, []);
    assert.equal(read(text).glucose.context, "");
    assert.equal(gluLine(text), "Glucose huyết: 6.4 mmol/L");
  });

  test("ADA, IDF, chuẩn là từ tham chiếu", () => {
    for (const tail of [" theo ADA", " theo IDF", " là chuẩn", " (ADA)"]) {
      assert.deepEqual(read(`Glucose: 6.4 mmol/L, sau ăn: 7.8 mmol/L${tail}`).glucoseExtra, [], tail);
    }
  });

  test("Ngoặc đánh giá mức độ và chữ 'là' vẫn giữ giá trị", () => {
    for (const note of ["cao", "thấp", "tăng", "giảm", "bất thường"]) {
      const bt = read(`Glucose đói: 6.4 mmol/L, sau ăn: 11.2 mmol/L (${note})`);
      assert.deepEqual(bt.glucoseExtra, [{ label: "sau ăn", value: "11.2", unit: "mmol/L" }], note);
    }
    const bt = read("Glucose đói: 6.4 mmol/L, sau ăn 2 giờ là 8.9 mmol/L");
    assert.deepEqual(bt.glucoseExtra, [{ label: "sau ăn 2h", value: "8.9", unit: "mmol/L" }]);
  });

  test("90000 ký tự lặp ' - ' không làm chậm", () => {
    const start = performance.now();
    read(`Glucose: 6.4 mmol/L${" - ".repeat(30000)}`);
    assert.ok(performance.now() - start < 200);
  });
});

// Người duyệt thêm (soát lần 4): khoảng chuẩn có đơn vị hai đầu không thành hai số đo
describe("T35 soát lần 4: khoảng chuẩn a mmol/L - b mmol/L", () => {
  test("không nhãn thì bỏ giá trị sau dấu gạch, có nhãn sau ăn thì giữ", () => {
    assert.deepEqual(read("Glucose: 3.9 mmol/L - 6.4 mmol/L").glucoseExtra, []);
    assert.equal(read("Glucose đói: 6.4 mmol/L - sau ăn: 8.9 mmol/L").glucoseExtra[0].value, "8.9");
  });
});
