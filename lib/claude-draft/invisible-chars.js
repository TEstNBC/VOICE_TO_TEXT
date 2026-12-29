// T109: loại ký tự tàng hình còn sót sau normalizeForStore (đã bỏ nhóm Cf: U+200B-D, U+2060, U+FEFF, U+00AD, U+202A-E, U+2066-9, U+180E).
// Chỉ làm văn bản "sạch" hơn để bộ lọc nhận ra từ khóa; không đụng dấu tiếng Việt (NFC), °C, µ, ⁹, ².

// Ký tự điều khiển C0/C1 (trừ \t \n \r) và ký tự trống không hiển thị mà không thuộc nhóm Cf
const HIDDEN_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u034F\u115F\u1160\u17B4\u17B5\u3164\uFFA0\u180B-\u180D\uFE00-\uFE0F\uFFFC\u{E0100}-\u{E01EF}\u180F\u2065\uFFF0-\uFFF8\uE000-\uF8FF\u{E0000}-\u{E00FF}\u{E01F0}-\u{E01FF}]/gu;
// Dấu cách đặc biệt (NBSP, U+2000-U+200A, U+202F, U+205F, U+3000, U+1680, U+2800 braille trống) đổi thành dấu cách thường
const SPECIAL_SPACE_PATTERN = /[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000\u2800]/g;

// Xóa ký tự tàng hình và đổi dấu cách đặc biệt thành dấu cách thường (độ phức tạp tuyến tính)
export function stripInvisibleChars(text) {
  return String(text ?? "").replace(HIDDEN_PATTERN, "").replace(SPECIAL_SPACE_PATTERN, " ");
}

// Dấu gạch dưới chỉ để lách lọc (Amoxicillin_3_lần): khi ra quyết định chặn thì coi như dấu cách
export function underscoreAsSpace(text) {
  return String(text ?? "").replaceAll("_", " ");
}
