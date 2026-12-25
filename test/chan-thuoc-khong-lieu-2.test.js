// Kiểm thử T61 (phần 2): từ chen mở rộng, đảo thứ tự, biệt dược, biến thể chữ "e", nhiều thuốc và hiệu năng.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { containsUnauthorisedDiagnosisOrRx } from "../lib/merge/pii-and-rx-guard.js";

describe("T61 — bộ lọc chặn câu dùng thuốc không ghi liều (phần 2)", () => {
  it("7. không chặn các câu đời thường, xét nghiệm, dị ứng hoặc không phải lệnh dùng thuốc", () => {
    const allowed = [
      "uống nước",
      "uống sữa",
      "dùng gậy",
      "truyền dịch",
      "uống thuốc đều",
      "tiêm chủng đầy đủ",
      "dị ứng aspirin",
      "Dị ứng aspirin",
      "xét nghiệm insulin",
      "Hẹn xét nghiệm insulin",
      "Dùng bữa sáng rồi xét nghiệm insulin",
      "Dùng mẫu xét nghiệm insulin",
      "Dùng chỉ số insulin đánh giá",
      "Dùng nồng độ insulin máu",
      "Hệ số tăng insulin máu",
      "Uống nhiều nước khi đau đầu",
    ];
    for (const sentence of allowed) {
      assert.equal(
        containsUnauthorisedDiagnosisOrRx(sentence),
        false,
        `Không được chặn: "${sentence}"`,
      );
      assert.equal(
        containsUnauthorisedDiagnosisOrRx(sentence, {
          rawCombinedInput: "Bệnh nhân khám định kỳ.",
        }),
        false,
        `Không được chặn (có nguồn): "${sentence}"`,
      );
    }
  });

  it("8. chặn câu chen tối đa 4 từ, đảo thứ tự thuốc trước động từ và biệt dược (kể cả dưới 6 chữ)", () => {
    const blocked = [
      "Uống kháng sinh amoxicillin",
      "Dùng thuốc hạ áp amlodipin",
      "Insulin tiêm mỗi tối",
      "Insulin tự tiêm mỗi tối",
      "Metformin uống sau ăn",
      "Amlodipin cần dùng buổi sáng",
      "Uống Panadol khi đau",
      "Uống Tiffy khi cảm",
      "Dùng Efferalgan hạ sốt",
      "Uống Hapacol buổi tối",
      "Uống Decolgen trị cảm",
      "Uống Glucophage sau ăn",
      "Uống Diamicron buổi sáng",
      "Dùng Januvia mỗi ngày",
      "Uống Concor buổi sáng",
      "Dùng Coversyl kiểm soát huyết áp",
      "Uống Lipitor buổi tối",
      "Dùng Crestor trước ngủ",
      "Uống Nexium trước ăn",
      "Uống Voltaren giảm đau",
      "Uống Plavix hằng ngày",
      "Tiêm Lantus buổi tối",
      "Tiêm Mixtard trước ăn",
      "Xịt Ventolin khi khó thở",
      "Uống Medrol buổi sáng",
    ];
    for (const sentence of blocked) {
      assert.equal(
        containsUnauthorisedDiagnosisOrRx(sentence),
        true,
        `Phải chặn (không nguồn): "${sentence}"`,
      );
    }
  });

  it("9. biến thể chữ 'e' cuối ở hai chiều (amlodipine <-> amlodipin) được coi là một thuốc", () => {
    // Nguồn có "e", câu không có "e"
    assert.equal(
      containsUnauthorisedDiagnosisOrRx("Dùng amlodipin buổi sáng", {
        rawCombinedInput: "Bệnh nhân kể đang dùng amlodipine hằng ngày.",
      }),
      false,
    );
    // Nguồn không có "e", câu có "e"
    assert.equal(
      containsUnauthorisedDiagnosisOrRx("Dùng amlodipine buổi sáng", {
        rawCombinedInput: "Bệnh nhân kể đang dùng amlodipin hằng ngày.",
      }),
      false,
    );
    // Tương tự với ghi chú bác sĩ và thuốc khác (omeprazole <-> omeprazol)
    assert.equal(
      containsUnauthorisedDiagnosisOrRx("Uống omeprazol trước ăn", {
        doctorNote: "Bác sĩ ghi: duy trì omeprazole buổi sáng.",
        validSources: ["bác sĩ"],
      }),
      false,
    );
    assert.equal(
      containsUnauthorisedDiagnosisOrRx("Uống omeprazole trước ăn", {
        doctorNote: "Bác sĩ ghi: duy trì omeprazol buổi sáng.",
        validSources: ["bác sĩ"],
      }),
      false,
    );
  });

  it("10. một câu có hai thuốc, một có trong nguồn, một không -> phải chặn", () => {
    const metforminOnly = {
      rawCombinedInput: "Bệnh nhân khai hằng ngày uống metformin sau ăn.",
    };
    assert.equal(
      containsUnauthorisedDiagnosisOrRx("uống metformin, insulin mỗi tối", metforminOnly),
      true,
    );
    assert.equal(
      containsUnauthorisedDiagnosisOrRx("uống metformin với gliclazid", metforminOnly),
      true,
    );
    assert.equal(
      containsUnauthorisedDiagnosisOrRx("uống metformin và gliclazid", metforminOnly),
      true,
    );
    // Nếu cả hai thuốc đều có trong nguồn -> được miễn
    assert.equal(
      containsUnauthorisedDiagnosisOrRx("uống metformin, insulin mỗi tối", {
        rawCombinedInput: "Bệnh nhân uống metformin và tiêm insulin mỗi tối.",
      }),
      false,
    );
  });

  it("11. xử lý chuỗi dài 20.000 ký tự dưới 1 giây (chống backtracking)", () => {
    const longSafe = "uống thuốc thêm viên nước sạch, ".repeat(700); // > 20.000 ký tự
    const longBlocked = `${"uống thuốc đều, ".repeat(1300)} tiêm insulin`; // > 20.000 ký tự
    assert.ok(longSafe.length >= 20000);
    assert.ok(longBlocked.length >= 20000);

    const start = performance.now();
    assert.equal(containsUnauthorisedDiagnosisOrRx(longSafe), false);
    assert.equal(containsUnauthorisedDiagnosisOrRx(longBlocked), true);
    const elapsedMs = performance.now() - start;
    assert.ok(elapsedMs < 1000, `Quá chậm: ${elapsedMs.toFixed(1)}ms`);
  });
});

describe("T61 — miễn trừ tiền sử không lan sang thuốc mới", () => {
  it("có động từ riêng thì là ý mới, vẫn chặn", () => {
    for (const text of ["Đang uống metformin, bắt đầu insulin", "Đang uống metformin và tiêm insulin"]) {
      assert.equal(containsUnauthorisedDiagnosisOrRx(text), true, text);
    }
  });
  it("chỉ liệt kê thuốc đang dùng thì không chặn", () => {
    assert.equal(containsUnauthorisedDiagnosisOrRx("Đang uống metformin, gliclazid"), false);
  });
});
