// Hàm thuần làm sạch ký tự XML 1.0, xử lý lone UTF-16 surrogate và tạo tên file xuất Word an toàn.
// Được dùng bởi template-schema.js và các module dựng nội dung .docx trên RAM.

import { maskResidualPii } from "../merge/pii-and-rx-guard.js";
import { WORD_MAX_LAB_FIELD_LEN } from "./constants.js";

const LONE_SURROGATE_PATTERN =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

// Loại bỏ lone UTF-16 surrogates để XML đầu ra luôn hợp lệ
export function toSafeUnicode(text) {
  return String(text ?? "").replace(LONE_SURROGATE_PATTERN, "");
}

// Xóa ký tự điều khiển không hợp lệ trong XML 1.0 (0x00-0x1F trừ tab/xuống dòng khi cho phép, 0x7F, 0xFFFE, 0xFFFF)
export function stripInvalidXmlChars(rawValue, preserveLineBreaks = false) {
  const normalized = String(rawValue ?? "").replace(/\r\n?/g, "\n");
  let output = "";

  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    const isAllowedBreak = preserveLineBreaks && (code === 0x09 || code === 0x0a);
    const isInvalid =
      (!isAllowedBreak && (code <= 0x1f || code === 0x7f)) ||
      code === 0xfffe ||
      code === 0xffff;

    if (!isInvalid) {
      output += normalized[i];
    } else if (!preserveLineBreaks && (code === 0x09 || code === 0x0a)) {
      output += " ";
    }
  }

  return output;
}

// Làm sạch chuỗi ngắn một dòng: lọc XML -> cắt thô (+128) -> che PII (nếu bật) -> cắt maxLen -> xóa lone surrogate
export function cleanSingleLineText(rawValue, maxLen = WORD_MAX_LAB_FIELD_LEN, shouldMaskPii = false) {
  const preCleaned = toSafeUnicode(
    stripInvalidXmlChars(rawValue, false).replace(/\s+/g, " ").trim()
  ).slice(0, maxLen + 128);
  const masked = shouldMaskPii ? maskResidualPii(preCleaned) : preCleaned;
  return toSafeUnicode(masked.slice(0, maxLen)).trim();
}

// Tạo tên file .docx an toàn từ mã ca khám (chỉ giữ [A-Za-z0-9-])
export function buildSafeExportFilename(caseId) {
  const safeId = String(caseId ?? "").replace(/[^A-Za-z0-9-]/g, "");
  return `Ho-so-${safeId || "ca-kham"}.docx`;
}
