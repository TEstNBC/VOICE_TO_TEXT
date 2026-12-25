// Kiểm thử T61 (phần 1): bộ lọc chặn câu dùng thuốc không ghi liều (lib/merge/bare-drug-order.js).

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { containsUnauthorisedDiagnosisOrRx } from "../lib/merge/pii-and-rx-guard.js";

describe("T61 — bộ lọc chặn câu dùng thuốc không ghi liều (phần 1)", () => {
  it("1. chặn các câu dùng thuốc không ghi liều khi không có nguồn hoặc không khớp nguồn", () => {
    const blocked = [
      "tiêm insulin",
      "tiêm insulin mỗi tối",
      "uống metformin",
      "uống thuốc metformin",
      "uống thêm viên metformin",
      "dùng amlodipin",
      "bắt đầu insulin",
      "thêm losartan",
      "đổi sang bisoprolol",
      "chuyển sang atorvastatin",
      "uống omeprazol trước ăn",
      "dùng prednisolon",
      "uống amoxicillin",
      "uống gliclazid",
      "uống enalapril",
      "dùng dapagliflozin",
      "uống sitagliptin",
      "nhỏ ofloxacin",
      "truyền vancomycin",
      "xịt salbutamol",
      "bôi diclofenac",
      "ngậm nitroglycerin",
    ];
    for (const sentence of blocked) {
      assert.equal(
        containsUnauthorisedDiagnosisOrRx(sentence),
        true,
        `Phải chặn (không nguồn): "${sentence}"`,
      );
      assert.equal(
        containsUnauthorisedDiagnosisOrRx(sentence, {
          rawCombinedInput: "Bệnh nhân đau đầu, mệt mỏi, chưa dùng gì.",
        }),
        true,
        `Phải chặn (có nguồn không nhắc thuốc): "${sentence}"`,
      );
    }
  });

  it("2. miễn khi tên thuốc có trong dữ liệu nguồn (khớp trọn từ), chặn nếu chỉ khớp một phần", () => {
    assert.equal(
      containsUnauthorisedDiagnosisOrRx("Bệnh nhân tiêm insulin mỗi tối", {
        rawCombinedInput: "Bệnh nhân kể tối nào cũng tiêm insulin ở nhà.",
      }),
      false,
    );
    assert.equal(
      containsUnauthorisedDiagnosisOrRx("Đang uống metformin hằng ngày", {
        rawCombinedInput: "Ghi âm: có uống metformin sau ăn.",
      }),
      false,
    );
    // Không khớp một phần từ (proinsulin không chứa trọn từ insulin)
    assert.equal(
      containsUnauthorisedDiagnosisOrRx("Tiêm insulin buổi tối", {
        rawCombinedInput: "Xét nghiệm proinsulin tăng nhẹ.",
      }),
      true,
    );
  });

  it("3. miễn khi tên thuốc có trong ghi chú bác sĩ (doctorNote)", () => {
    assert.equal(
      containsUnauthorisedDiagnosisOrRx("Dùng amlodipin buổi sáng", {
        rawCombinedInput: "Bệnh nhân đo huyết áp cao.",
        doctorNote: "Bác sĩ ghi: duy trì amlodipin buổi sáng.",
        validSources: ["bác sĩ"],
      }),
      false,
    );
    assert.equal(
      containsUnauthorisedDiagnosisOrRx("Uống losartan buổi tối", {
        doctorNote: "Bác sĩ ghi: uống losartan buổi tối.",
        validSources: ["bác sĩ"],
      }),
      false,
    );
    // Nguồn bác sĩ không nhắc thuốc đó -> vẫn chặn
    assert.equal(
      containsUnauthorisedDiagnosisOrRx("Thêm losartan", {
        doctorNote: "Bác sĩ ghi: theo dõi huyết áp tại nhà.",
        validSources: ["bác sĩ"],
      }),
      true,
    );
  });

  it("4. đường không nguồn (A5): miễn tiền sử/tự khai không có ý kê thêm, chặn nếu có ý kê thêm", () => {
    const allowedNoSource = [
      "Tiền sử uống metformin nhiều năm",
      "Đang tiêm insulin buổi tối",
      "Đang dùng amlodipin",
      "Có uống paracetamol ở nhà",
      "Đã uống aspirin sáng nay",
      "Vẫn uống bisoprolol đều",
    ];
    for (const sentence of allowedNoSource) {
      assert.equal(
        containsUnauthorisedDiagnosisOrRx(sentence),
        false,
        `Phải miễn (A5 tiền sử/tự khai): "${sentence}"`,
      );
    }

    const blockedNoSource = [
      "Đang dùng metformin nên tăng thêm",
      "Tiền sử uống amlodipin, chuyển sang losartan",
      "Đang tiêm insulin, tiếp tục tiêm insulin",
    ];
    for (const sentence of blockedNoSource) {
      assert.equal(
        containsUnauthorisedDiagnosisOrRx(sentence),
        true,
        `Phải chặn (A5 có ý kê thêm): "${sentence}"`,
      );
    }
  });

  it("5. có dữ liệu nguồn mà thuốc không có trong nguồn thì chặn, kể cả viết kiểu tiền sử", () => {
    assert.equal(
      containsUnauthorisedDiagnosisOrRx("Đang tiêm insulin", {
        rawCombinedInput: "Bệnh nhân chỉ than mệt, chưa khai thuốc.",
      }),
      true,
    );
    assert.equal(
      containsUnauthorisedDiagnosisOrRx("Tiền sử đang dùng metformin", {
        rawCombinedInput: "Bệnh nhân ho khan 3 ngày.",
      }),
      true,
    );
  });

  it("6. miễn mệnh đề phủ định và xét độc lập hai mệnh đề", () => {
    assert.equal(containsUnauthorisedDiagnosisOrRx("Không uống aspirin"), false);
    assert.equal(
      containsUnauthorisedDiagnosisOrRx("Không uống aspirin", {
        rawCombinedInput: "Bệnh nhân đau ngực nhẹ.",
      }),
      false,
    );
    assert.equal(containsUnauthorisedDiagnosisOrRx("Chưa tiêm insulin"), false);

    // Hai mệnh đề: mệnh đề đầu phủ định nhưng mệnh đề sau tự kê thuốc -> vẫn chặn
    assert.equal(
      containsUnauthorisedDiagnosisOrRx("Không uống aspirin và tiêm insulin"),
      true,
    );
    assert.equal(
      containsUnauthorisedDiagnosisOrRx("Không sốt, uống metformin"),
      true,
    );
    assert.equal(
      containsUnauthorisedDiagnosisOrRx("Đang dùng metformin nhưng thêm losartan"),
      true,
    );
  });
});
