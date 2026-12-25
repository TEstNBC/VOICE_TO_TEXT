// Chuẩn hóa và che thông tin định danh tồn dư trong lời trao đổi trước khi lưu vào kho tạm 72 giờ.
// Dùng NFC để giữ nguyên chỉ số mũ y khoa (như 10⁹/L, m²), chỉ đổi ký tự fullwidth sang ASCII rồi lọc PII.

import { maskResidualPii } from "../merge/pii-and-rx-guard.js";

const FULLWIDTH_ASCII_PATTERN = /[\uFF01-\uFF5E]/g;
const ZERO_WIDTH_PATTERN = /[\u200B-\u200D\u2060\uFEFF]/g;

// Chuẩn hóa chuỗi lời thoại và che PII tồn dư; trả chuỗi rỗng nếu đầu vào không phải chuỗi
export function prepareTranscriptForStore(text) {
  if (typeof text !== "string") return "";

  const normalized = text
    .normalize("NFC")
    .replace(FULLWIDTH_ASCII_PATTERN, (char) => char.normalize("NFKC"))
    .replace(ZERO_WIDTH_PATTERN, "");

  return maskResidualPii(normalized).trim();
}
