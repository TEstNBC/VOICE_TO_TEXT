// Bộ lọc che thông tin định danh (PII) và chặn AI tự chẩn đoán bệnh hoặc kê toa/liều thuốc mới.
// Xuất normalizeNoAccent, maskResidualPii, isBlockedSectionHeading và containsUnauthorisedDiagnosisOrRx.

import { ALLOWED_SECTION_HEADINGS, MERGE_SOURCE_KEYS } from "./constants.js";
import {
  BARE_VERB_DOSE_PATTERN,
  DOSAGE_RX_PATTERN,
  dosageQuantitiesPresentInInput,
  legacyDosagePresentInInput,
  isSingleSelfReportedDose,
} from "./dosage-rx-patterns.js";
import { isMonitoringOnly } from "./monitoring-only.js";
import { hasUnauthorisedBareDrugOrder } from "./bare-drug-order.js";
import { hasNewOrderIntent, hasOnlyAllowedAccents, hasStrictNewOrderIntent } from "./new-order-intent.js";
import { maskGroupedPii } from "./grouped-pii-mask.js";
import { maskBareNameLines } from "./bare-name-mask.js";

import {
  MASKED_PII_TOKEN, CCCD_PATTERN, VN_MOBILE_PHONE_PATTERN,
  VN_LANDLINE_PHONE_PATTERN, LABELED_PII_PATTERN, ADDRESS_LABELED_PATTERN,
  NAME_AFTER_PATIENT_PATTERN, ADDRESS_NO_COLON_PATTERN, EMAIL_PATTERN, LEADING_CONCLUSION_PATTERN,
  INLINE_DIAGNOSIS_RX_PATTERN, NEGATION_CONTEXT_PATTERN, HISTORY_CONTEXT_PATTERN,
  SELF_REPORT_PATTERN, BLOCKED_HEADING_PATTERN,
} from "./pii-guard-patterns.js";

export { MASKED_PII_TOKEN };

// Dấu kết hợp còn sót sau NFC (chữ Việt hợp lệ đã thành ký tự dựng sẵn); kẻ xấu chèn vào giữa chữ số để né mẫu PII
const LEFTOVER_COMBINING_MARK_PATTERN = /[\u0300-\u036f]/g;

// Chuẩn hóa bỏ dấu tiếng Việt, chuyển chữ thường và gom khoảng trắng về 1 dấu cách
export function normalizeNoAccent(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// Che CCCD 12 số và SĐT VN trước rồi che nhãn họ tên/SĐT/địa chỉ, giữ nguyên ngày giờ lâm sàng và sinh hiệu
export function maskResidualPii(text) {
  if (typeof text !== "string" || !text) return "";
  // Chuẩn hóa NFC trước để chữ có dấu dạng tổ hợp (NFD) vẫn khớp đúng các mẫu tiếng Việt bên dưới;
  // sau NFC, dấu kết hợp còn sót là dấu rời (dùng để cài giữa chữ số/chữ cái lách bộ lọc) nên bỏ đi
  const nfc = text.normalize("NFC").replace(LEFTOVER_COMBINING_MARK_PATTERN, "");
  const masked = maskGroupedPii(nfc)
    .replace(CCCD_PATTERN, MASKED_PII_TOKEN)
    .replace(VN_MOBILE_PHONE_PATTERN, MASKED_PII_TOKEN)
    .replace(VN_LANDLINE_PHONE_PATTERN, MASKED_PII_TOKEN)
    .replace(ADDRESS_LABELED_PATTERN, MASKED_PII_TOKEN)
    .replace(LABELED_PII_PATTERN, MASKED_PII_TOKEN)
    .replace(ADDRESS_NO_COLON_PATTERN, MASKED_PII_TOKEN)
    .replace(NAME_AFTER_PATIENT_PATTERN, MASKED_PII_TOKEN)
    .replace(EMAIL_PATTERN, MASKED_PII_TOKEN);
  return maskBareNameLines(masked);
}

// Tách đoạn câu/vế quanh vị trí khớp để tránh từ phủ định ở câu trước làm lọt chẩn đoán ở câu sau
function getSurroundingSegment(text, index, separatorRegex) {
  let start = 0;
  let end = text.length;
  for (let i = index - 1; i >= 0; i -= 1) {
    if (separatorRegex.test(text[i])) {
      start = i + 1;
      break;
    }
  }
  for (let i = index; i < text.length; i += 1) {
    if (separatorRegex.test(text[i])) {
      end = i;
      break;
    }
  }
  return text.slice(start, end);
}

// Phát hiện AI tự chẩn đoán bệnh hoặc kê toa/liều thuốc mới; chặn lách qua câu phủ định nhưng giữ tiền sử bệnh nhân
export function containsUnauthorisedDiagnosisOrRx(bulletContent, options = {}) {
  const opts =
    typeof options === "string"
      ? { rawCombinedInput: options, doctorNote: "", validSources: [] }
      : (options ?? {});
  // strictNewOrder (T150): soát chữ "tăng" thẳng, không nới tên bệnh; bản nháp Claude dùng để biết dòng nào được nới
  const newOrderIntent =
    opts.strictNewOrder || !hasOnlyAllowedAccents(bulletContent) ? hasStrictNewOrderIntent : hasNewOrderIntent;
  const doctorNoteNorm = normalizeNoAccent(opts.doctorNote);
  const rawInputNorm = normalizeNoAccent(opts.rawCombinedInput || opts.doctorNote);
  const hasDoctorSource =
    Array.isArray(opts.validSources) &&
    opts.validSources.includes(MERGE_SOURCE_KEYS.DOCTOR);

  const normContent = normalizeNoAccent(bulletContent);
  if (!normContent || isMonitoringOnly(bulletContent)) return false; // câu chỉ là việc theo dõi chỉ số

  // Nhãn kết luận mở đầu dòng: luôn chặn, trừ khi có nguồn bác sĩ và nội dung sau nhãn thật sự nằm trong doctorNote
  const leadingMatch = normContent.match(LEADING_CONCLUSION_PATTERN);
  if (leadingMatch) {
    const labelNorm = leadingMatch[1];
    const afterLabel = normContent
      .slice(leadingMatch[0].length)
      .replace(/^[:\s-]+/, "")
      .replace(/[.!?]+$/, "")
      .trim();
    const allowedByDoctor =
      hasDoctorSource &&
      Boolean(afterLabel) &&
      doctorNoteNorm.includes(labelNorm) &&
      doctorNoteNorm.includes(afterLabel);
    if (!allowedByDoctor) return true;
  }

  const checks = [
    { pattern: INLINE_DIAGNOSIS_RX_PATTERN, isDosage: false },
    { pattern: DOSAGE_RX_PATTERN, isDosage: true },
    // Liều "trần" chỉ bị chặn khi số lượng không có trong dữ liệu nguồn
    { pattern: BARE_VERB_DOSE_PATTERN, isDosage: true, allowIfInInput: true },
  ];

  // Liên từ (và/nhưng/còn/mà) đổi thành dấu phẩy cùng độ dài để ngắt mệnh đề, tránh "không sốt và chẩn đoán X" lọt
  const clauseText = normContent.replace(/\b(?:va|nhung|con|ma)\b/g, (w) => `,${" ".repeat(w.length - 1)}`);

  for (const { pattern, isDosage, allowIfInInput } of checks) {
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(normContent)) !== null) {
      const matchedPhrase = match[0].trim();
      if (!matchedPhrase) continue;

      if (allowIfInInput && dosageQuantitiesPresentInInput(matchedPhrase, rawInputNorm)) continue;

      const clauseSeg = getSurroundingSegment(clauseText, match.index, /[.!?;,]/);

      // Miễn lọc nguồn bác sĩ: cả mệnh đề chứa cụm (không chỉ cụm ngắn) phải nằm trong ghi chú bác sĩ
      if (
        hasDoctorSource &&
        doctorNoteNorm.includes(matchedPhrase) &&
        doctorNoteNorm.includes(clauseSeg.trim().replace(/[.!?]+$/, ""))
      ) {
        continue;
      }

      const hasNegationOrHistory =
        NEGATION_CONTEXT_PATTERN.test(clauseSeg) ||
        HISTORY_CONTEXT_PATTERN.test(clauseSeg);

      // Miễn tự khai CHỈ áp cho mẫu liều trần mới; mẫu cũ giữ đúng hành vi như main
      const isSelfReport =
        allowIfInInput &&
        !rawInputNorm &&
        !newOrderIntent(clauseSeg, normContent) &&
        isSingleSelfReportedDose(clauseSeg, SELF_REPORT_PATTERN);
      if (isSelfReport) continue;

      if (hasNegationOrHistory) {
        const inInput = allowIfInInput
          ? dosageQuantitiesPresentInInput(matchedPhrase, rawInputNorm)
          : legacyDosagePresentInInput(matchedPhrase, rawInputNorm) && dosageQuantitiesPresentInInput(matchedPhrase, rawInputNorm);
        if (!isDosage || inInput) {
          continue;
        }
      }

      return true;
    }
  }

  // Chặn câu dùng thuốc không ghi liều khi tên thuốc không có trong dữ liệu nguồn
  if (hasUnauthorisedBareDrugOrder(normContent, rawInputNorm, doctorNoteNorm, newOrderIntent)) {
    return true;
  }

  return false;
}

// Kiểm tra tiêu đề mục in hoa có chứa dấu ':' hoặc từ khóa chẩn đoán/kê đơn/định danh bị cấm hay không
export function isBlockedSectionHeading(headingText) {
  const raw = String(headingText ?? "");
  if (raw.includes(":")) return true;
  const norm = normalizeNoAccent(raw);
  if (!norm) return true;
  // Chỉ chấp nhận tiêu đề nằm trong danh sách cho phép; tên người, tên bệnh in hoa đều bị loại
  if (!ALLOWED_SECTION_HEADINGS.includes(norm)) return true;
  return BLOCKED_HEADING_PATTERN.test(norm) || containsUnauthorisedDiagnosisOrRx(raw);
}
