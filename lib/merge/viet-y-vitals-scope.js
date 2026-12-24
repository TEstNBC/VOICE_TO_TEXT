// Phạm vi của chữ số cũ / số đích trên dòng "HA T: ..., P: ...": chỉ áp cho cặp số mà chữ đó thật sự nói tới.
// Chữ có kèm nội dung khác ("tiền sử tăng huyết áp", "ở nhà mất ngủ", "mục tiêu 130/80") là lời kể, không xóa số.

import { TAIL_RE } from "./viet-y-vitals-trust.js";

const WORDS = TAIL_RE.source;
const NAMES = "(?:là|đo|của|số|chỉ\\s*số|kết\\s*quả|theo\\s*sổ|từ|HA|huyết\\s*áp|áp\\s*huyết)(?![\\p{L}])";
const PREFIX = `(?:(?:đó|đây)(?![\\p{L}])\\s*)?(?:${NAMES}\\s*)*`;
// Cả mệnh đề chỉ là cụm số cũ / số đích ("lần trước", "đó là số đích", "(đích)", "đo hôm qua")
const ONLY_RE = new RegExp(`^[\\s\\-–*•(:]*${PREFIX}${WORDS}(?:\\s*${NAMES})*[\\s):]*$`, "iu");
// Cụm đứng sát trước nhãn tay hoặc cặp số ("đích P:", "lần trước HA tay phải", "Tiền sử: HA T:")
const LEAD_RE = new RegExp(`${WORDS}[\\s:]*(?:${NAMES}[\\s:]*)*(?:(?:(?:tay|bên)\\s*)?(?:trái|phải|T|P)(?![\\p{L}])[\\s:=]*)?(?:là\\s*)?(?:\\(viết tay\\)\\s*)?$`, "iu");
// Số đo đi kèm không làm đứt mạch giữa cặp số và chữ phía sau ("..., mạch 84 hôm qua")
const READING_RE = /(?<![\p{L}])(?:nhịp\s*tim|nhịp\s*mạch|mạch|HR|SpO[2₂]|nhịp\s*thở|nhiệt\s*độ)\s*(?:(?:tay\s*)?(?:trái|phải|T|P)(?![\p{L}])\s*)?(?:[:=]\s*)?(?:\d{1,3}(?:[.,]\d{1,2})?|\[\d{1,3}\?\]|\(trống\))(?:\s*(?:%|l\s*\/\s*p|lần\s*\/\s*phút|bpm|°\s*C))?|mm\s*Hg|\((?:bình\s*thường|BT)\)/giu;
// Dấu ngăn mệnh đề; dấu phẩy, chấm thập phân không tính
const CLAUSE_RE = /[;|]|[,.](?!\d)/;

// Mệnh đề chứa vị trí at, tính từ dấu ngăn gần nhất
export const clauseBefore = (line, at) => line.slice(Math.max(0, at - 160), at).split(CLAUSE_RE).at(-1);
const bare = (clause) => clause.normalize("NFC").replace(READING_RE, " ").trim();

// Cụm số cũ đứng ngay trước một số đo khác là lời dẫn cho số đó ("..., lần trước, HA P: 170/100")
const NEXT_READING_RE = /^(?:HA|huyết\s*áp|tay|trái|phải|T|P)(?![\p{L}])|^\d{2,3}\s*\//iu;
// "Từ hôm qua, HA T: ..." kể thời điểm bắt đầu triệu chứng, không phải số cũ
const SINCE_RE = /^\s*từ(?![\p{L}])/iu;
const POINTS_BACK_RE = /^[\s(]*(?:đó|đây)(?![\p{L}])/iu;

// Đứng trước: sát nhãn trong cùng mệnh đề, hoặc cả mệnh đề liền trước chỉ là cụm đó
export function isOldBefore(line, at) {
  const clauses = line.slice(Math.max(0, at - 160), at).split(CLAUSE_RE);
  return LEAD_RE.test(clauses.at(-1)) || (clauses.length > 1 && ONLY_RE.test(clauses.at(-2)) && !SINCE_RE.test(clauses.at(-2)));
}

// Đứng sau: phần còn lại của mệnh đề, hoặc mệnh đề kế tiếp, chỉ gồm cụm đó
export function isOldAfter(line, end) {
  const [same, ...next] = line.slice(end, end + 160).split(CLAUSE_RE);
  if (ONLY_RE.test(bare(same))) return true;
  const rest = next.map(bare).filter(Boolean);
  if (!rest.length || !ONLY_RE.test(rest[0])) return false;
  return POINTS_BACK_RE.test(rest[0]) || !NEXT_READING_RE.test(rest[1] ?? "");
}
