// Kiểm thử tự động cho bộ hậu kiểm gạch đầu dòng gộp hồ sơ (lib/merge/bullet-sanitizer.js).
// Xác minh bắt buộc nhãn [Nguồn: ...], loại bịa nguồn/chẩn đoán/kê thuốc, che PII giữ sinh hiệu và bảo toàn số xét nghiệm.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { attachComputedLabFlags } from "../lib/labs/lab-service.js";
import {
  buildDemoMergedBullets,
  containsUnauthorisedDiagnosisOrRx,
  formatLabBulletLines,
  maskResidualPii,
  sanitizeAndValidateMergedBullets,
} from "../lib/merge/bullet-sanitizer.js";

describe("bullet-sanitizer (maskResidualPii, diagnosis/Rx guard, sanitize & demo)", () => {
  test("1. buildDemoMergedBullets: mọi dòng gạch đầu dòng đều kết thúc bằng [Nguồn: ...]", () => {
    const labs = attachComputedLabFlags([
      { name: "WBC", value: "11,2", unit: "G/L", reference: "4,0–10,0", flag: "normal" },
    ]);
    const res = buildDemoMergedBullets({
      speechText: "Ho khan 3 ngày. Không sốt.",
      handwritingText: "HA 135/85 mmHg.",
      computedLabs: labs,
      doctorNote: "Tổng trạng tỉnh táo.",
    });
    const bullets = res.draft.split("\n").filter((l) => l.startsWith("- "));
    assert.equal(res.bulletCount, bullets.length);
    assert.equal(bullets.length, 5);
    for (const line of bullets) {
      assert.match(line, /\[Nguồn:\s*(ghi âm|viết tay|xét nghiệm|bác sĩ)\]$/);
    }
  });

  test("2. sanitizeAndValidateMergedBullets: chuẩn hóa * và • về - và giữ dòng hợp lệ", () => {
    const res = sanitizeAndValidateMergedBullets({
      aiText: "DIỄN BIẾN\n* Ho khan 3 ngày [Nguồn: ghi âm]\n• HA 135/85 mmHg [Nguồn: ghi âm, viết tay]",
      activeSources: new Set(["ghi âm", "viết tay"]),
      computedLabs: [],
      rawCombinedInput: "Ho khan 3 ngày. HA 135/85 mmHg.",
    });
    assert.equal(res.bulletCount, 2);
    assert.ok(res.draft.includes("DIỄN BIẾN\n- Ho khan 3 ngày [Nguồn: ghi âm]"));
    assert.ok(res.draft.includes("- HA 135/85 mmHg [Nguồn: ghi âm, viết tay]"));
  });

  test("3. xóa sạch dòng AI thiếu nhãn [Nguồn: ...]", () => {
    const res = sanitizeAndValidateMergedBullets({
      aiText: "- Ho khan 3 ngày.\n- Không sốt [Nguồn: ghi âm]",
      activeSources: new Set(["ghi âm"]),
      rawCombinedInput: "Ho khan 3 ngày. Không sốt.",
    });
    assert.equal(res.bulletCount, 1);
    assert.equal(res.draft.includes("Ho khan 3 ngày"), false);
  });

  test("4. xóa sạch dòng AI gắn nguồn không có ở đầu vào (đơn hoặc ghép)", () => {
    const res = sanitizeAndValidateMergedBullets({
      aiText: [
        "- Nhiệt độ 37°C [Nguồn: viết tay]",
        "- Ho khan 3 ngày [Nguồn: ghi âm, viết tay]",
        "- Không khó thở [Nguồn: ghi âm]",
      ].join("\n"),
      activeSources: new Set(["ghi âm"]),
      rawCombinedInput: "Không khó thở.",
    });
    assert.equal(res.bulletCount, 1);
    assert.equal(res.draft, "- Không khó thở [Nguồn: ghi âm]");
  });

  test("5. xóa sạch dòng AI gắn nguồn lạ hoặc rỗng", () => {
    const res = sanitizeAndValidateMergedBullets({
      aiText: [
        "- Nguồn mạng [Nguồn: internet]",
        "- Nguồn rỗng [Nguồn:   ]",
        "- Ghi nhận ho nhẹ [Nguồn: ghi âm]",
      ].join("\n"),
      activeSources: new Set(["ghi âm"]),
      rawCombinedInput: "Ho nhẹ.",
    });
    assert.equal(res.bulletCount, 1);
    assert.equal(res.draft, "- Ghi nhận ho nhẹ [Nguồn: ghi âm]");
  });

  test("6. xóa dòng AI tự viết [Nguồn: xét nghiệm] để chống AI sửa số liệu", () => {
    const labs = attachComputedLabFlags([
      { name: "Bạch cầu (WBC)", value: "11,2", unit: "G/L", reference: "4,0–10,0" },
    ]);
    const res = sanitizeAndValidateMergedBullets({
      aiText: "- Bạch cầu bình thường 5,0 [Nguồn: xét nghiệm]\n- Ho khan [Nguồn: ghi âm]",
      activeSources: new Set(["ghi âm", "xét nghiệm"]),
      computedLabs: labs,
      rawCombinedInput: "Ho khan.",
    });
    assert.equal(res.draft.includes("bình thường 5,0"), false);
    assert.ok(res.draft.includes("- Bạch cầu (WBC): 11,2 G/L (tham chiếu 4,0–10,0) — Cao [Nguồn: xét nghiệm]"));
  });

  test("7. loại bỏ dòng AI tự bịa chẩn đoán bệnh hoặc phác đồ điều trị", () => {
    const aiText = [
      "- Chẩn đoán: Viêm phế quản cấp [Nguồn: ghi âm]",
      "- Nghi ngờ mắc bệnh viêm phổi [Nguồn: ghi âm]",
      "- Đề xuất điều trị kháng sinh theo phác đồ [Nguồn: ghi âm]",
      "- Ho khan 3 ngày [Nguồn: ghi âm]",
    ].join("\n");
    const res = sanitizeAndValidateMergedBullets({
      aiText,
      activeSources: new Set(["ghi âm"]),
      rawCombinedInput: "Người bệnh ho khan 3 ngày.",
    });
    assert.equal(res.bulletCount, 1);
    assert.equal(res.draft, "- Ho khan 3 ngày [Nguồn: ghi âm]");
  });

  test("8. loại bỏ dòng AI tự bịa kê đơn hoặc liều dùng thuốc mới", () => {
    const aiText = [
      "- Kê đơn: Amoxicillin 500mg uống 2 viên/ngày [Nguồn: ghi âm]",
      "- Tiêm 1 ống/lần vào buổi sáng [Nguồn: bác sĩ]",
      "- Uống nước ấm thấy dễ chịu [Nguồn: ghi âm]",
    ].join("\n");
    const res = sanitizeAndValidateMergedBullets({
      aiText,
      activeSources: new Set(["ghi âm", "bác sĩ"]),
      rawCombinedInput: "Uống nước ấm thấy dễ chịu. Tổng trạng ổn.",
    });
    assert.equal(res.bulletCount, 1);
    assert.equal(res.draft, "- Uống nước ấm thấy dễ chịu [Nguồn: ghi âm]");
    assert.equal(containsUnauthorisedDiagnosisOrRx("uống 2 viên/ngày", "chỉ uống nước ấm"), true);
  });

  test("9. giữ nguyên ý hợp lệ trong ghi chú bác sĩ với nhãn [Nguồn: bác sĩ]", () => {
    const doctorInput = "Tổng trạng tỉnh táo. Bác sĩ ghi nhận kê đơn hỗ trợ uống 1 viên/ngày theo hồ sơ cũ.";
    const res = sanitizeAndValidateMergedBullets({
      aiText: `- ${doctorInput} [Nguồn: bác sĩ]`,
      activeSources: new Set(["bác sĩ"]),
      rawCombinedInput: doctorInput,
    });
    assert.equal(res.bulletCount, 1);
    assert.ok(res.draft.endsWith("[Nguồn: bác sĩ]"));
  });

  test("10. maskResidualPii che số điện thoại VN, CCCD 12 số và nhãn định danh", () => {
    const masked = maskResidualPii(
      "Họ tên: Nguyễn Văn A; SĐT: 0912345678, số khác +84905111222, số cách 0912 345 678, CCCD 001090123456."
    );
    assert.equal(masked.includes("Nguyễn Văn A"), false);
    assert.equal(masked.includes("0912345678"), false);
    assert.equal(masked.includes("84905111222"), false);
    assert.equal(masked.includes("0912 345 678"), false);
    assert.equal(masked.includes("001090123456"), false);
    assert.ok(masked.includes("[đã ẩn thông tin định danh]"));
  });

  test("11. maskResidualPii giữ nguyên 100% trị số huyết áp, nhiệt độ và chỉ số xét nghiệm", () => {
    const clinical = "HA 135/85 mmHg, nhiệt độ 36,7°C, WBC 11,2 G/L, định tính <0,5 mg/L, giờ 08:30.";
    assert.equal(maskResidualPii(clinical), clinical);
  });

  test("12. formatLabBulletLines giữ nguyên số liệu và đủ 4 cờ Cao/Thấp/Bình thường/Không so được", () => {
    const computed = attachComputedLabFlags([
      { name: "WBC", value: "11,2", unit: "G/L", reference: "4,0–10,0", flag: "normal" },
      { name: "HGB", value: "126", unit: "g/L", reference: "130–170", flag: "high" },
      { name: "Glucose", value: "5,3", unit: "mmol/L", reference: "3,9–6,4", flag: "low" },
      { name: "CRP định tính", value: "<0,5", unit: "mg/L", reference: "<5,0", flag: "high" },
    ]);
    const lines = formatLabBulletLines(computed);
    assert.equal(lines.length, 4);
    assert.equal(lines[0], "- WBC: 11,2 G/L (tham chiếu 4,0–10,0) — Cao [Nguồn: xét nghiệm]");
    assert.equal(lines[1], "- HGB: 126 g/L (tham chiếu 130–170) — Thấp [Nguồn: xét nghiệm]");
    assert.equal(lines[2], "- Glucose: 5,3 mmol/L (tham chiếu 3,9–6,4) — Bình thường [Nguồn: xét nghiệm]");
    assert.equal(lines[3], "- CRP định tính: <0,5 mg/L (tham chiếu <5,0) — Không so được [Nguồn: xét nghiệm]");
  });

  test("13. loại bỏ tiêu đề mục mồ côi khi các gạch đầu dòng bên dưới bị lọc hết", () => {
    const res = sanitizeAndValidateMergedBullets({
      aiText: "CHẨN ĐOÁN SƠ BỘ\n- Chẩn đoán: Viêm họng [Nguồn: ghi âm]\nGHI NHẬN\n- Rát họng nhẹ [Nguồn: ghi âm]",
      activeSources: new Set(["ghi âm"]),
      rawCombinedInput: "Rát họng nhẹ.",
    });
    assert.equal(res.bulletCount, 1);
    assert.equal(res.draft.includes("CHẨN ĐOÁN SƠ BỘ"), false);
    assert.equal(res.draft, "GHI NHẬN\n- Rát họng nhẹ [Nguồn: ghi âm]");
  });

  test("14. maskResidualPii không che nhầm ngày giờ lâm sàng và vẫn che SĐT di động/cố định", () => {
    const dates = "Khám 08-12-2026 09:30, xét nghiệm 03.12.2026 8h, theo dõi 05.12.2026-07.12.2026, HA 135/85.";
    assert.equal(maskResidualPii(dates), dates);

    const phones = "Liên hệ 0912.345.678, 091 234 5678, +84 905 111 222 hoặc 028 3822 1234.";
    const masked = maskResidualPii(phones);
    assert.equal(masked.includes("0912.345.678"), false);
    assert.equal(masked.includes("091 234 5678"), false);
    assert.equal(masked.includes("905 111 222"), false);
    assert.equal(masked.includes("3822 1234"), false);
  });

  test("15. maskResidualPii che nhãn họ tên/SĐT/địa chỉ nhưng giữ nguyên câu lâm sàng sau dấu chấm", () => {
    const text1 = "Họ tên: Nguyễn Văn A. Ho khan 3 ngày";
    const res1 = maskResidualPii(text1);
    assert.equal(res1.includes("Nguyễn Văn A"), false);
    assert.ok(res1.includes("Ho khan 3 ngày"));

    const text2 = "SĐT: 0912.345.678. Ho khan 3 ngày; Địa chỉ: 12 Trần Phú. Không sốt";
    const res2 = maskResidualPii(text2);
    assert.equal(res2.includes("0912.345.678"), false);
    assert.equal(res2.includes("12 Trần Phú"), false);
    assert.ok(res2.includes("Ho khan 3 ngày"));
    assert.ok(res2.includes("Không sốt"));
  });

  test("16. chặn tiêu đề mục chứa dấu ':' hoặc từ khóa chẩn đoán kể cả khi dưới có gạch đầu dòng hợp lệ", () => {
    const res = sanitizeAndValidateMergedBullets({
      aiText: "CHẨN ĐOÁN: VIÊM PHỔI\n- Ho khan 3 ngày [Nguồn: ghi âm]",
      activeSources: new Set(["ghi âm"]),
      rawCombinedInput: "Ho khan 3 ngày.",
    });
    assert.equal(res.bulletCount, 1);
    assert.equal(res.draft.includes("CHẨN ĐOÁN"), false);
    assert.equal(res.draft.includes("VIÊM PHỔI"), false);
    assert.equal(res.draft, "- Ho khan 3 ngày [Nguồn: ghi âm]");
  });

  test("17. lời khai phủ định 'chưa có chẩn đoán' không làm lọt dòng AI kết luận chẩn đoán (kể cả không dấu)", () => {
    const res = sanitizeAndValidateMergedBullets({
      aiText: [
        "- Chẩn đoán: Viêm phổi [Nguồn: ghi âm]",
        "- Chan doan: Viem phoi [Nguồn: ghi âm]",
        "- Chuẩn đoán: Viêm phế quản [Nguồn: ghi âm]",
        "- Ho khan 3 ngày [Nguồn: ghi âm]",
      ].join("\n"),
      activeSources: new Set(["ghi âm"]),
      rawCombinedInput: "Người bệnh khai chưa có chẩn đoán trước đây, ho khan 3 ngày.",
      doctorNote: "",
    });
    assert.equal(res.bulletCount, 1);
    assert.equal(res.draft, "- Ho khan 3 ngày [Nguồn: ghi âm]");
  });

  test("18. giữ lại câu tiền sử/phủ định hợp lệ của bệnh nhân và không chặn nhầm", () => {
    const aiText = [
      "- Chưa uống thuốc gì [Nguồn: ghi âm]",
      "- Người bệnh chưa có toa thuốc điều trị tại nhà [Nguồn: ghi âm]",
      "- Tiền sử được chẩn đoán viêm dạ dày ở tuyến trước [Nguồn: ghi âm]",
      "- Đang uống thuốc huyết áp ở nhà [Nguồn: ghi âm]",
    ].join("\n");
    const res = sanitizeAndValidateMergedBullets({
      aiText,
      activeSources: new Set(["ghi âm"]),
      rawCombinedInput:
        "Chưa uống thuốc gì. Người bệnh chưa có toa thuốc điều trị tại nhà. Tiền sử được chẩn đoán viêm dạ dày ở tuyến trước. Đang uống thuốc huyết áp ở nhà.",
      doctorNote: "",
    });
    assert.equal(res.bulletCount, 4);
    assert.ok(res.draft.includes("Chưa uống thuốc gì"));
    assert.ok(res.draft.includes("chưa có toa thuốc điều trị tại nhà"));
    assert.ok(res.draft.includes("Tiền sử được chẩn đoán viêm dạ dày ở tuyến trước"));
    assert.ok(res.draft.includes("Đang uống thuốc huyết áp ở nhà"));
  });

  test("19. chặn nhãn ghép [Nguồn: ghi âm, xét nghiệm] và chặn nhãn [Nguồn: ...] giả lồng trong nội dung", () => {
    const res = sanitizeAndValidateMergedBullets({
      aiText: [
        "- Bạch cầu tăng [Nguồn: ghi âm, xét nghiệm]",
        "- Ho khan [Nguồn: bác sĩ] giả mạo [Nguồn: ghi âm]",
        "- Ho khan về đêm [Nguồn: ghi âm]",
      ].join("\n"),
      activeSources: new Set(["ghi âm", "xét nghiệm"]),
      rawCombinedInput: "Ho khan về đêm.",
      doctorNote: "",
    });
    assert.equal(res.textBulletCount, 1);
    assert.equal(res.draft, "- Ho khan về đêm [Nguồn: ghi âm]");
  });
});
