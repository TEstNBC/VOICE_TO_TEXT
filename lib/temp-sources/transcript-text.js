// Chuẩn hóa và che thông tin định danh tồn dư trong lời trao đổi trước khi lưu vào kho tạm 72 giờ.
// Dùng NFC để giữ nguyên chỉ số mũ y khoa (như 10⁹/L, m²), chỉ đổi ký tự fullwidth sang ASCII rồi lọc PII.

import { maskResidualPii } from "../merge/pii-and-rx-guard.js";

const FULLWIDTH_ASCII_PATTERN = /[\uFF01-\uFF5E]/g;
// Mọi ký tự định dạng vô hình (zero-width, soft hyphen, dấu đổi chiều chữ) vì chen giữa số thì bộ lọc không nhận ra
const INVISIBLE_PATTERN = /\p{Cf}/gu;
// Các kiểu gạch nối Unicode giữa hai chữ số đổi thành "-" để bộ lọc SĐT nhận ra
const DIGIT_DASH_PATTERN = /(?<=\d)[\u2010-\u2015](?=\d)/g;

// Chuẩn hóa chuỗi lời thoại và che PII tồn dư; trả chuỗi rỗng nếu đầu vào không phải chuỗi
export function prepareTranscriptForStore(text) {
  if (typeof text !== "string") return "";

  const normalized = text
    .normalize("NFC")
    .replace(FULLWIDTH_ASCII_PATTERN, (char) => char.normalize("NFKC"))
    .replace(INVISIBLE_PATTERN, "")
    .replace(DIGIT_DASH_PATTERN, "-");

  return maskResidualPii(normalized).trim();
}
