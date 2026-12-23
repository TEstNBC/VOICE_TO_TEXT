// Mẫu nhận số tham chiếu (số đơn, khoảng, huyết áp) và quy tắc xác định số đó thuộc chỉ số nào.

import { hasReferenceKeyword } from "./viet-y-reference-guard.js";

const UNIT = "(?:mm ?hg|mmol\\/l|mg\\/dl|l\\/p|bpm|lần\\/ph(?:út)?|nhịp\\/ph(?:út)?|%|°\\s*C|độ\\s*C|°)";
const NUM = "(?:\\[\\d{1,3}(?:[.,]\\d+)?\\?\\]|\\d{1,3}(?:[.,]\\d+)?)";
const SEP = "(?:[-–—~]|đến|tới)";
const RANGE = `${NUM}(?: ?${SEP} ?${NUM})?`;
// Một vế: số, khoảng a-b, a/b hoặc a-b/c-d, có thể kèm dấu so sánh
const PART = `(?:(?:[<>]=?|[≤≥]) ?)?${RANGE}(?: ?\\/ ?${RANGE})?`;
// Số đứng sát cuối đoạn trước ngoặc, lấy trọn cả khoảng "vế - vế"
export const VALUE_RE = new RegExp(`(?<![\\p{L}\\p{N}.,/])(${PART}(?:(?: ?${UNIT})? ?${SEP} ?${PART})?) ?(${UNIT})? ?$`, "iu");
export const TAIL_UNIT_RE = new RegExp(`^ ?${UNIT}(?![\\p{L}])`, "iu");
// Ngay trước số khớp còn "số -" hay "số /" nghĩa là đang cắt nửa khoảng, không được tách
export const HALF_CUT_RE = new RegExp(`(?:(?<![\\p{L}\\p{N}.,])\\d+(?:[.,]\\d+)?|\\]|${UNIT}) ?(?:${SEP}|\\/) ?$`, "iu");

// Nhãn đói/sau ăn được phép đứng giữa từ khóa và số
const MEAL_LABEL = "(?:(?:(?:khi|lúc) ?)?đói|sau ?ăn(?: ?(?:sáng|trưa|chiều|tối)(?![\\p{L}]))?(?: ?\\d ?(?:h|giờ|tiếng)(?![\\p{L}\\d]))?)";

// Phần được phép đứng giữa từ khóa và số; còn chữ khác nghĩa là có thể đã sang chỉ số khác
const ALLOWED_GAP_RE = new RegExp(
  `\\(viết tay\\)|${MEAL_LABEL}|${UNIT}|(?<![\\p{L}])(?:trái|phải|tay|T|P|huyết|máu|mao mạch|tĩnh mạch|là|đo|đến|tới)(?![\\p{L}])|(?<=\\d ?)(?:h|giờ|tiếng)(?![\\p{L}])`,
  "giu",
);
// Ngoặc ghi ngưỡng chuẩn "(BT)", "(tham chiếu ...)" cũng được phép đứng giữa
export const isCleanGap = (gap) =>
  !/\p{L}/u.test(gap.replace(/\([^()]{0,80}\)/g, (p) => (hasReferenceKeyword(p) ? " " : p)).replace(ALLOWED_GAP_RE, " "));

// Trả loại chỉ số, hoặc "" nếu không chắc (clean = giữa từ khóa và số không có chữ lạ)
export function resolveKind(value, unit, keyword, clean) {
  const u = unit.toLowerCase();
  if (u.startsWith("mm") && u.endsWith("hg")) return "bp";
  if (value.includes("/")) return "bp";
  if (/^[°đ]/.test(u)) return clean && ["forehead", "palm", "sole"].includes(keyword) ? keyword : "temp";
  if (!clean) return "";
  if (/^(?:l\/p|bpm|lần|nhịp)/.test(u)) return "hr";
  if (/^(?:mmol|mg)/.test(u)) return keyword === "" ? "" : "glucose";
  if (u === "%") return keyword === "spo2" ? "spo2" : "";
  return keyword || "";
}
