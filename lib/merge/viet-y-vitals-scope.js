// Phạm vi của chữ số cũ / số đích trên dòng "HA T: ..., P: ...": chỉ áp cho cặp số mà chữ đó thật sự nói tới.
// Chữ có kèm nội dung khác ("tiền sử tăng huyết áp", "ở nhà mất ngủ", "mục tiêu 130/80") là lời kể, không xóa số.

import { TAIL_RE } from "./viet-y-vitals-trust.js";

const WORDS = TAIL_RE.source;
// Động từ đo ("đo được", "ghi nhận", "BN tự đo"), "sau/trước uống thuốc" và "đích điều trị" cũng là phần của cụm số cũ / số đích.
// Mỗi nhánh là một từ riêng, không chồng nhau, để regex lặp không backtracking cấp số nhân
const MED_NAME = "(?:HA|huyết\\s{1,3}áp|hạ\\s{1,3}áp|tim\\s{1,3}mạch)";
const MED_PART = "(?:(?:buổi\\s{1,3})?(?:sáng|trưa|chiều|tối|đêm))";
const MED_TIMING = `(?:trước|sau)\\s{1,3}(?:khi\\s{1,3})?(?:uống|dùng)\\s{1,3}thuốc(?:\\s{1,3}${MED_NAME})?(?:\\s{1,3}${MED_PART})?`;
const VERBS = `ghi\\s+nhận|(?<=(?:đo|nhận)\\s+)được|tự(?=\\s+đo)|(?:BN|bệnh\\s+nhân)(?=\\s+(?:tự\\s+)?đo)(?<!của\\s+(?:BN|bệnh\\s+nhân))|(?<=của\\s+)(?:BN|bệnh\\s+nhân)|(?<=(?:đích|mục\\s*tiêu)\\s+)điều\\s*trị|${MED_TIMING}`;
const NAMES = `(?:là|đo|của|số|chỉ\\s*số|kết\\s*quả|theo\\s*sổ|từ|HA|huyết\\s*áp|áp\\s*huyết|${VERBS})(?![\\p{L}])`;
const PREFIX = `(?:(?:đó|đây)(?![\\p{L}])\\s*)?(?:${NAMES}\\s*)*`;
// Cả mệnh đề chỉ là cụm số cũ / số đích ("lần trước", "đó là số đích", "(đích)", "đo hôm qua")
const ONLY_RE = new RegExp(`^[\\s\\-–*•(:]*${PREFIX}${WORDS}(?:\\s*${NAMES})*[\\s):]*$`, "iu");
// Số đo đi kèm không làm đứt mạch giữa cặp số và chữ phía sau ("..., mạch 84 hôm qua")
const READING_RE = /(?<![\p{L}])(?:nhịp\s*tim|nhịp\s*mạch|mạch|HR|SpO[2₂]|nhịp\s*thở|nhiệt\s*độ)\s*(?:(?:tay\s*)?(?:trái|phải|T|P)(?![\p{L}])\s*)?(?:[:=]\s*)?(?:\d{1,3}(?:[.,]\d{1,2})?|\[\d{1,3}\?\]|\(trống\)|‹.›)(?:\s*(?:%|l\s*\/\s*p|lần\s*\/\s*phút|bpm|°\s*C))?|mm\s*Hg|\((?:bình\s*thường|BT)\)/giu;
// Dấu ngăn mệnh đề; dấu phẩy, chấm thập phân không tính
const CLAUSE_RE = /[;|]|[,.](?!\d)/;
const SPLIT_KEEP_RE = /([;|]|[,.](?!\d))/;
const HAND_NOTE_RE = /\(\s*(?:viết\s*tay|mực[^()\n]{0,12})\s*\)/giu;

// Mệnh đề chứa vị trí at, tính từ dấu ngăn gần nhất
export const clauseBefore = (line, at) => line.slice(Math.max(0, at - 160), at).split(CLAUSE_RE).at(-1);
const bare = (clause) => clause.normalize("NFC").replace(READING_RE, " ").trim();

// Cụm số cũ đứng ngay trước một số đo khác là lời dẫn cho số đó ("..., lần trước, HA P: 170/100")
const NEXT_READING_RE = /^(?:HA|huyết\s*áp|tay|trái|phải|T|P)(?![\p{L}])|^\d{2,3}\s*\//iu;
// "Từ hôm qua, HA T: ..." kể thời điểm bắt đầu triệu chứng, không phải số cũ
const SINCE_RE = /^\s*từ(?![\p{L}])/iu;
const POINTS_BACK_RE = /^[\s(]*(?:đó|đây)(?![\p{L}])/iu;

// "Đau đầu từ (tối) hôm qua / 2 hôm trước HA ..." kể lúc bắt đầu triệu chứng. "Số đo từ hôm qua", "từ lần trước" vẫn là số cũ
const SINCE_PHRASE_RE = /(?<![\p{L}])(?<!(?:HA|huyết\s*áp|áp\s*huyết|đo|số|kết\s*quả|sổ)[\s:]{0,3})từ\s+(?:(?:sáng|trưa|chiều|tối|đêm)\s+)?(?:\d{1,2}\s+)?(?:hôm\s*qua|(?:hôm|tuần|tháng|đợt)\s*(?:trước|rồi))(?!\s*(?:đo|ghi)(?![\p{L}]))/giu;
export const dropSincePhrase = (text) => text.replace(SINCE_PHRASE_RE, "bệnh");

// Quy tắc chung cho phần đứng trước con số (trong cùng mệnh đề):
//  - số đích, tiền sử, số cũ, trước đây: luôn là số cũ, trừ "chưa đạt / vượt / trên mức đích: ..." (đó là số đang đo)
//  - mốc thời gian (hôm qua, lần trước, ở nhà): chỉ là số cũ khi đứng đầu mệnh đề, gắn với HA / đo / số / kết quả,
//    hoặc đứng sau một số đo khác; có chữ triệu chứng đứng trước thì là lời kể
const PHRASE_RE = new RegExp(WORDS, "giu");
// Các từ được phép chen giữa; mỗi nhánh là một từ trọn vẹn khác nhau nên không backtracking
const CONNECT_RE = new RegExp(
  `^(?:[\\s:=~<>≤≥→\\-–*•]|(?:là|đo|được|ghi|nhận|tự|của|cho|số|chỉ|kết|quả|theo|sổ|từ|HA|huyết|áp|BN|bệnh|nhân|người|tay|bên|trái|phải|T|P|khoảng|dưới|điều|trị|mức|lúc|khi|tại|dao|động|trung|bình|đó|đây|${MED_TIMING})(?![\\p{L}]))*$`,
  "iu",
);
const START_RE = /^[\s\-–*•:]*(?:(?:HA|huyết|áp|đo|được|ghi|nhận|số|chỉ|kết|quả|theo|sổ|khám|tái|điều|trị|BN|bệnh|nhân|người|lúc|khi|có|đó|đây|là|của|tự|từ|cho|tại|tay|trái|phải|T|P)(?![\p{L}])[\s:]*)*$/iu;
// Chặn nhánh "HA|huyết áp" khớp vào tên thuốc sau "bỏ/quên/ngưng/không/chưa uống/dùng thuốc ..."
const NO_MED = "(?<!(?:quên|bỏ|ngưng|ngừng|không|chưa)\\s{1,3})";
const NOT_MED_NAME = "(?<!(?:quên|bỏ|ngưng|ngừng|không|chưa)\\s{1,3}(?:uống|dùng)\\s{1,3}thuốc\\s{1,3})";
const ATTACH_RE = new RegExp(
  `(?:(?<![\\p{L}])(?:${NOT_MED_NAME}(?:HA|huyết\\s*áp|áp\\s*huyết)|đo|được|ghi|nhận|số|kết\\s*quả|sổ|đơn|toa|phiếu|hồ\\s*sơ|khám|điều\\s*trị|BN|bệnh\\s+nhân|${NO_MED}(?:uống|dùng)\\s{1,3}thuốc(?:\\s{1,3}${MED_NAME})?(?:\\s{1,3}${MED_PART})?)[\\s:]*(?:(?:từ|lúc|khi|của|là)[\\s:]*)?|\\/\\s*\\d{2,3}\\]?\\s*(?:mm\\s*Hg)?\\s*)$`,
  "iu",
);
const MEASURE_NEXT_RE = /^[\s:]*(?:(?:BN|bệnh\s+nhân)\s+)?(?:tự\s+)?(?:đo|ghi)(?![\p{L}])/iu;
const PAST_RE = /số\s*cũ|trước\s*đây|tiền\s*sử/iu;
const TARGET_RE = /đích|mục|chỉ\s*tiêu|mong|cần/iu;
const NOT_TARGET_RE = /(?<![\p{L}])(?:(?:chưa|không)\s+(?:đạt|về|tới|đến)(?:\s+được)?|vượt(?:\s+quá)?|quá|trên|dưới|cao\s+hơn|thấp\s+hơn|so\s+với)(?:\s+(?:mức|ngưỡng|HA|huyết\s*áp))*\s*$/iu;

// "HA đã đạt đích 125/75": số đang đo. "cần / phải / để HA đạt đích 130/80" thì vẫn là số đích
const REACHED_RE = /^[\s\-–*•]*(?:(?:hiện(?:\s+tại)?|nay)\s+)?(?:HA|huyết\s*áp)\s+(?:(?:đã|đang)\s+)?đạt\s*$/iu;

function leadsOld(rawClause) {
  // Bỏ chú thích cách ghi trước, rồi mới bỏ dấu ngoặc: "HA đích (viết tay): ..."
  const clause = dropSincePhrase(rawClause.normalize("NFC").replace(HAND_NOTE_RE, " ").replace(/[()]/g, " "));
  const hits = [...clause.matchAll(PHRASE_RE)];
  const endOf = (hit) => hit.index + hit[0].length;
  if (!hits.length) return false;
  const after = clause.slice(endOf(hits.at(-1)));
  if (!CONNECT_RE.test(after)) return false;
  // Gom các cụm viết liền ("tuần trước đo ở nhà", "mục tiêu cần đạt")
  let first = hits.length - 1;
  while (first > 0 && CONNECT_RE.test(clause.slice(endOf(hits[first - 1]), hits[first].index))) first -= 1;
  const chain = hits.slice(first);
  const before = clause.slice(0, chain[0].index);
  if (chain.some((hit) => PAST_RE.test(hit[0]))) return true;
  // "chưa đạt đích 150/90" không có dấu ngăn thì không rõ là số đo hay số đích: để trống
  if (chain.some((hit) => TARGET_RE.test(hit[0]))) return !REACHED_RE.test(before) && !(NOT_TARGET_RE.test(before) && /[:\-–]|HA|huyết\s*áp/iu.test(after));
  return START_RE.test(before) || ATTACH_RE.test(before) || chain.some((hit) => MEASURE_NEXT_RE.test(clause.slice(endOf(hit))));
}

// Đứng trước: sát nhãn trong cùng mệnh đề, hoặc cả mệnh đề liền trước chỉ là cụm đó.
// commaOnly (huyết áp chung): mệnh đề liền trước chỉ tính khi ngăn bằng dấu phẩy; dấu chấm là câu khác
export function isOldBefore(line, at, commaOnly = false) {
  const parts = line.slice(Math.max(0, at - 160), at).split(SPLIT_KEEP_RE);
  if (leadsOld(parts.at(-1))) return true;
  if (parts.length < 3 || (commaOnly && parts.at(-2) !== ",")) return false;
  const previous = parts.at(-3).normalize("NFC").replace(HAND_NOTE_RE, " ");
  return ONLY_RE.test(previous) && !SINCE_RE.test(previous);
}

// Đứng sau: phần còn lại của mệnh đề, hoặc mệnh đề kế tiếp, chỉ gồm cụm đó
export function isOldAfter(line, end) {
  const [same, ...next] = line.slice(end, end + 160).split(CLAUSE_RE);
  if (ONLY_RE.test(bare(same))) return true;
  const rest = next.map(bare).filter(Boolean);
  if (!rest.length || !ONLY_RE.test(rest[0])) return false;
  return POINTS_BACK_RE.test(rest[0]) || !NEXT_READING_RE.test(rest[1] ?? "");
}

// Huyết áp chung: trả bộ lọc cho các cặp số trong một ô. Số cũ / số đích đứng sát trước hoặc ghi ngay sau thì bỏ;
// cặp viết liền danh sách với số đã bỏ ("..: 170/100, 165/95") cũng bỏ
const SAME_LIST_RE = /^\s*(?:mm\s*Hg)?\s*(?:[,;\/\-–.]|và)?\s*$/iu;

export function makeOldValueFilter() {
  let oldEnd = null;
  return (cell, start, end) => {
    // Chỉ xét tới hết câu; dấu chấm, chấm phẩy mở câu khác
    const rest = cell.slice(end, end + 80).replace(HAND_NOTE_RE, " ").split(/[;|]|\.(?!\d)/)[0];
    const old = isOldBefore(cell, start, true) || isOldAfter(rest, 0)
      || (oldEnd !== null && SAME_LIST_RE.test(cell.slice(oldEnd, start)));
    oldEnd = old ? end : null;
    return old;
  };
}
