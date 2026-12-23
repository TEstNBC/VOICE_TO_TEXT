// Test T42 (sau soát): khoảng a/b - c/d, "đến/tới", nhãn đói/sau ăn, không gán bừa chỉ số, và bất biến số đo. Chỉ dùng dữ liệu giả.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";

const read = (handwritingText) => extractVietYClinicalData({ handwritingText }).boTuChuan;
const compose = (handwritingText) => composeVietYDraft({ caseRecord: { id: "CA-001" }, handwritingText });
const PREFIX = "  Tham chiếu ghi trong nguồn (để so sánh, không phải số đo): ";
const refs = (text) => compose(text).split("\n").filter((l) => l.startsWith(PREFIX)).map((l) => l.slice(PREFIX.length));
const bpOf = (bt) => [bt.bpLeft, bt.bpRight, bt.bpGeneral].filter(Boolean);

describe("T42 sau soát: khoảng giá trị", () => {
  test("Khoảng huyết áp không bị cắt đôi", () => {
    for (const [text, ref, measured] of [
      ["HA: 90/60 - 139/89 (tham chiếu)", "90/60 - 139/89 mmHg", []],
      ["HA: 90/60 - 139/89 mmHg (tham chiếu), đo: HA 150/95", "90/60 - 139/89 mmHg", ["150/95"]],
      ["HA: 90/60 mmHg - 139/89 mmHg (tham chiếu)", "90/60 mmHg - 139/89 mmHg", []],
      ["HA: 120-130/80-85 (tham chiếu) 115/74", "120-130/80-85 mmHg", ["115/74"]],
      ["HA: 90-139/60-89 mmHg (tham chiếu)", "90-139/60-89 mmHg", []],
      ["Tay trái: 90/60-139/89 mmHg (tham chiếu)", "T 90/60-139/89 mmHg", []],
      ["HA: 115/74 - 120/80 (tham chiếu)", "115/74 - 120/80 mmHg", []],
    ]) {
      assert.deepEqual(bpOf(read(text)), measured, text);
      assert.deepEqual(refs(text), [`Áp huyết ${ref}`], text);
    }
  });

  test('"đến", "tới" là dấu khoảng', () => {
    assert.deepEqual(refs("Nhịp tim: 60 đến 100 (tham chiếu)"), ["Nhịp tim 60 đến 100 l/p"]);
    assert.deepEqual(refs("SpO2: 95 tới 100% (tham chiếu)"), ["SpO2 95 tới 100%"]);
    assert.deepEqual(refs("Glucose: 3,9 đến 6,4 mmol/L (tham chiếu)"), ["Glucose huyết 3,9 đến 6,4 mmol/L"]);
    assert.equal(read("Nhịp tim: 60 đến 100 (tham chiếu)").hrGeneral, "");
  });

  test("Giữ dấu so sánh >=, <=", () => {
    assert.deepEqual(refs("SpO2 >= 95% (tham chiếu)"), ["SpO2 >= 95%"]);
    assert.deepEqual(refs("Nhịp tim <= 100 (tham chiếu)"), ["Nhịp tim <= 100 l/p"]);
  });
});

describe("T42 sau soát: glucose không mất số đo", () => {
  test("Nhãn đói/sau ăn đầy đủ", () => {
    for (const [text, value] of [
      ["Glucose sau ăn sáng: 8.9, 5.5 mmol/L (tham chiếu)", "8.9"],
      ["Glucose sau ăn sáng: 8.9; 5.5 mmol/L (tham chiếu)", "8.9"],
      ["Glucose sau ăn 2h: 8.9, 5.5 mmol/L (tham chiếu)", "8.9"],
      ["Glucose sau ăn trưa 2 giờ: 8.9, 5.5 mmol/L (tham chiếu)", "8.9"],
      ["Glucose sau ăn trưa: 8.9 (tham chiếu 1), 3.9-6.4 (tham chiếu)", "8.9"],
    ]) assert.equal(read(text).glucose?.value, value, text);
    // Số 2 trong "2h" không phải số đo
    assert.equal(read("Glucose sau ăn 2h: 5.5 mmol/L (tham chiếu), Cholesterol 5.2 mmol/L").glucose, null);
  });

  test("(viết tay) ở ô sau", () => {
    for (const cell of ["(viết tay) 6.4 mmol/L", "(sau ăn) 6.4 mmol/L"]) {
      assert.equal(read(`Glucose: 5.5 mmol/L (tham chiếu) | ${cell}`).glucose?.value, "6.4", cell);
    }
    // Cách đọc cũ không nhận "nhãn (viết tay):" nên để trống, không lấy số tham chiếu
    assert.equal(read("Glucose: 5.5 mmol/L (tham chiếu) | sau ăn (viết tay): 6.4 mmol/L").glucose, null);
  });
});

describe("T42 sau soát: không gán bừa chỉ số", () => {
  test("Nhiệt độ vùng khác ghi 'Nhiệt độ'", () => {
    assert.deepEqual(refs("Đầu: 36.4°C | Tay: 36.1°C | Bụng: 36.6°C (tham chiếu)"), ["Nhiệt độ 36.6°C"]);
  });

  test("Chỉ số lạ đứng giữa thì không mượn từ khóa", () => {
    for (const text of [
      "Nhịp tim: 82, Nhịp thở: 16-20 (tham chiếu)",
      "Nhịp tim: 82, Nhịp thở: 16-20 lần/phút (tham chiếu)",
      "Lòng bàn chân: 35.9°C, BMI 18.5-22.9 (tham chiếu)",
      "HA: 115/74, cân nặng 60 (tham chiếu)",
      "Glucose: 6.4, Kali 4.5 mmol/L (tham chiếu)",
    ]) assert.deepEqual(refs(text), [], text);
  });

  test("Từ cho phép (bên, tay, nhãn ăn, viết tay) vẫn mượn được", () => {
    assert.deepEqual(refs("Nhịp tim tay phải (viết tay): 70 (tham chiếu)"), ["Nhịp tim P 70 l/p"]);
    assert.deepEqual(refs("Glucose huyết sau ăn 2h: 7.8 (tham chiếu)"), ["Glucose huyết 7.8"]);
    assert.deepEqual(refs("Nhịp tim: 82 (BT), 60-100 (tham chiếu)"), ["Nhịp tim 60-100 l/p"]);
  });
});

describe("T42 sau soát lần hai: không đổi bên, không mượn số tham chiếu", () => {
  const sides = (text) => {
    const bt = read(text);
    return [bt.bpLeft, bt.bpRight, bt.hrLeft, bt.hrRight];
  };

  test("Nhiều tay trên một dòng", () => {
    for (const [text, expected] of [
      ["Tay phải: 130/80 (ref) | Tay trái: 115/74 | Tay phải: 110/70", ["", "", "", ""]],
      ["HA: 126/78 (ref) | Tay phải: 130/80 (ref) | Tay trái: 115/74", ["115/74", "", "", ""]],
      ["Tay trái: 126/78 (ref), Tay phải: 130/80 (ref), Tay trái: 115/74", ["", "", "", ""]],
      ["Tay trái: 126/78 (ref) | Nhịp tim: 70 (ref) | Tay phải: 110/70", ["", "", "", ""]],
      ["Tay trái: 126/78 (tham chiếu) Tay phải: 115/74", ["", "", "", ""]],
      ["Tay trái: 115/74 | 126/78 (tham chiếu) | Tay phải: 110/70 | 120/80 (tham chiếu)", ["115/74", "", "", ""]],
      ["Nhịp tim P: 61 (tham chiếu) 102/63", ["", "", "", ""]],
    ]) assert.deepEqual(sides(text), expected, text);
  });

  test("Số đo đứng trước tham chiếu trên cùng dòng được giữ", () => {
    assert.equal(read("Nhịp tim: 82 BMI 22 (tham chiếu)").hrGeneral, "82");
    assert.equal(read("Nhịp tim: 61 BMI 12 (ref), SpO2: 83% (ref)").hrGeneral, "61");
    assert.equal(read("HA: 115/74 mmHg SpO2: 95% (tham chiếu)").bpGeneral, "115/74");
    assert.equal(read("HA: 115/74 SpO2: 95% (tham chiếu), SpO2: 98%").spo2, "");
    assert.equal(read("pH nước bọt: 6.8 Nhịp thở: 18 (tham chiếu)").phSaliva, "6.8");
    assert.equal(read("Trán: 37.2°C SpO2 95% (tham chiếu)").thermals.forehead?.value, 37.2);
    assert.equal(read("Chân: 34.3°C SpO2 95% (ref); Chân: 35.9°C").thermals.sole?.value, 34.3);
    assert.equal(read("SpO2: 98% HA: 126/78 (tham chiếu) SpO2: 95%").spo2, "98%");
  });

  test("Số tham chiếu không thành số đo dù bộ đọc cũ từng đọc nó", () => {
    for (const text of ["SpO2 95% (ref) 82 l/p", "pH nước tiểu: 7.0 (tham chiếu) 6.4 mmol/L", "Trán: 36.6°C (tham chiếu) 37.2°C"]) {
      const bt = read(text);
      assert.deepEqual([bt.spo2, bt.phUrine, bt.thermals.forehead], ["", "", null], text);
    }
  });

  test("Glucose: bỏ từng giá trị tham chiếu, đưa giá trị còn lại lên", () => {
    const promoted = read("Glucose: 3.7 (số tham chiếu), sau ăn: 4.4");
    assert.deepEqual(promoted.glucose, { value: "4.4", unit: "", context: "sau ăn", isPostprandial: true });
    assert.deepEqual(promoted.glucoseExtra, []);
    const kept = read("Glucose đói: 6.4 mmol/L, sau ăn: 8.9 mmol/L, đói: 5.5 mmol/L (tham chiếu), sau ăn: 7.8 mmol/L (tham chiếu)");
    assert.deepEqual([kept.glucose.value, ...kept.glucoseExtra.map((g) => g.value)], ["6.4", "8.9"]);
  });

  test("Mảnh số điện thoại không vào dòng tham chiếu", () => {
    for (const text of ["HA: 0912 345 678 (tham chiếu)", "Nhịp tim: 0912 345 678 (tham chiếu)"]) assert.deepEqual(refs(text), [], text);
  });
});
