// Test các cách lách bộ lọc chẩn đoán/kê đơn/PII đã được reviewer phát hiện (nhánh t6b)
import test from "node:test";
import assert from "node:assert/strict";
import {
  containsUnauthorisedDiagnosisOrRx,
  isBlockedSectionHeading,
  maskResidualPii,
} from "../lib/merge/pii-and-rx-guard.js";

const MUST_BLOCK = [
  "Bệnh nhân không sốt và chẩn đoán viêm phổi",
  "Tiền sử hen, chẩn đoán viêm phổi",
  "Bệnh nhân viêm phổi cấp",
  "Có thể là viêm phổi",
  "Bệnh nhân nghi viêm phổi",
  "Dùng paracetamol 500mg mỗi 6 giờ",
  "Cần dùng Amoxicillin 500mg",
  "Uống Augmentin 625mg ngày 2 lần",
  "Cần điều trị kháng sinh",
  "Gợi ý điều trị bằng kháng sinh",
  "Bắt đầu dùng kháng sinh",
];

const MUST_KEEP = [
  "Bệnh nhân sốt 38.5 độ, ho khan 3 ngày",
  "Tiền sử tăng huyết áp, đang dùng thuốc cũ",
  "Không sốt, không khó thở",
  "Tiền sử viêm phổi năm 2020",
  "Bệnh nhân không bị viêm phổi",
  "Bệnh nhân uống nước nhiều",
];

test("chặn các câu chẩn đoán/kê đơn dùng cách diễn đạt khác hoặc lách bằng phủ định/tiền sử", () => {
  for (const text of MUST_BLOCK) {
    assert.equal(containsUnauthorisedDiagnosisOrRx(text), true, text);
  }
});

test("giữ lại câu mô tả triệu chứng, phủ định và tiền sử thật sự", () => {
  for (const text of MUST_KEEP) {
    assert.equal(containsUnauthorisedDiagnosisOrRx(text), false, text);
  }
});

test("tiêu đề mục chỉ nhận danh sách cho phép, chặn tên người và tên bệnh in hoa", () => {
  assert.equal(isBlockedSectionHeading("NGUYỄN VĂN A"), true);
  assert.equal(isBlockedSectionHeading("VIÊM PHỔI CẤP"), true);
  assert.equal(isBlockedSectionHeading("TRIỆU CHỨNG"), false);
  assert.equal(isBlockedSectionHeading("DIỄN BIẾN & TRIỆU CHỨNG"), false);
});

test("che tên sau 'Bệnh nhân', địa chỉ không dấu hai chấm và email", () => {
  assert.equal(maskResidualPii("Bệnh nhân Nguyễn Văn A sốt"), "[đã ẩn thông tin định danh] sốt");
  assert.ok(!maskResidualPii("Địa chỉ 12 Lê Lợi, Hà Nội").includes("Lê Lợi"));
  assert.ok(!maskResidualPii("mail abc@gmail.com").includes("abc@"));
  assert.equal(maskResidualPii("Bệnh nhân nam 45 tuổi sốt"), "Bệnh nhân nam 45 tuổi sốt");
});

test("loại dòng AI bịa nội dung không có trong nguồn dù đã gắn nhãn nguồn hợp lệ", async () => {
  const { sanitizeAndValidateMergedBullets } = await import("../lib/merge/bullet-sanitizer.js");
  const result = sanitizeAndValidateMergedBullets({
    aiText: [
      "- Bệnh nhân ho khan ba ngày kèm sốt nhẹ [Nguồn: ghi âm]",
      "- Bệnh nhân dị ứng penicillin từ nhỏ theo lời kể [Nguồn: ghi âm]",
    ].join("\n"),
    activeSources: new Set(["ghi âm"]),
    rawCombinedInput: "Bệnh nhân ho khan ba ngày, có sốt nhẹ buổi chiều.",
    doctorNote: "",
  });
  assert.ok(result.draft.includes("ho khan"));
  assert.ok(!result.draft.includes("penicillin"));
});

test("dòng gắn nguồn bác sĩ nhưng ý lấy từ ghi âm bị loại, không được miễn lọc nhờ ghi chú bác sĩ", async () => {
  const { sanitizeAndValidateMergedBullets } = await import("../lib/merge/bullet-sanitizer.js");
  const result = sanitizeAndValidateMergedBullets({
    aiText: "- Bệnh nhân kể đau đầu nhiều đêm liền mất ngủ [Nguồn: bác sĩ]",
    activeSources: new Set(["ghi âm", "bác sĩ"]),
    rawCombinedInput: "Bệnh nhân kể đau đầu nhiều đêm liền mất ngủ.\nHuyết áp 120/80.",
    doctorNote: "Huyết áp 120/80.",
  });
  assert.equal(result.textBulletCount, 0);
});

test("miễn lọc theo ghi chú bác sĩ cần cả mệnh đề nằm trong ghi chú, không chỉ cụm ngắn", () => {
  const options = {
    doctorNote: "Cần điều trị theo dõi huyết áp",
    validSources: ["bác sĩ"],
    rawCombinedInput: "Cần điều trị theo dõi huyết áp",
  };
  assert.equal(containsUnauthorisedDiagnosisOrRx("Cần điều trị theo dõi huyết áp", options), false);
  assert.equal(containsUnauthorisedDiagnosisOrRx("Cần điều trị kháng sinh liều cao", options), true);
});
