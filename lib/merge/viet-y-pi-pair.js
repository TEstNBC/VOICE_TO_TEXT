// Cặp PI / PR Trái – Phải của một kinh. Ngoặc ngắn ngay sau số ("(thấp)", "(đích 4,0)") được bỏ qua, số trong ngoặc không phải số đo.

import { TAIL_RE } from "./viet-y-vitals-trust.js";

const NOTE = "(?:\\s*\\(([^()\\n]{0,30})\\))?";
const PI_VALUE = "(\\[[^\\]\\n]+\\]|\\([^()\\n]{0,30}\\)|[^\\s/|;(]+)";
export const PI_PAIR_RE = new RegExp(
  `PI\\s*(?:Trái|T(?![\\p{L}\\p{N}]))\\s*[:=]?\\s*${PI_VALUE}${NOTE}\\s*[/|;]\\s*(?:PI\\s*)?(?:Phải|P(?![\\p{L}\\p{N}]))\\s*[:=]?\\s*${PI_VALUE}${NOTE}`,
  "iu",
);
const PR_TOKEN = "(?:\\[[^\\]\\n]+\\?\\]|\\(trống\\)|\\d{2,3}(?!\\s*[-–]\\s*\\d))";
export const PR_PAIR_RE = new RegExp(
  `PR\\s*(?:Trái|T(?![\\p{L}\\p{N}]))\\s*[:=]?\\s*(${PR_TOKEN})?${NOTE}\\s*[/|;]\\s*(?:PR\\s*)?(?:Phải|P(?![\\p{L}\\p{N}]))\\s*[:=]?\\s*(${PR_TOKEN})?${NOTE}`,
  "iu",
);

// "(lần trước)" không kèm số riêng nghĩa là chính số đứng trước là số cũ / số đích: để trống.
// Cả ô chỉ là một ngoặc "(đích 4,0)", "(3,45)" thì không có số đo
export function piValue(value, note = "") {
  if (value?.startsWith("(") && value !== "(trống)") return "";
  return !/[\d‹]/.test(note) && TAIL_RE.test(note.normalize("NFC")) ? "" : value;
}
