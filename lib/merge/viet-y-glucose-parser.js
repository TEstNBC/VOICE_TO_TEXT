// Đọc Glucose/Đường huyết từ phiếu, gồm cả giá trị thứ hai trở đi (đói / sau ăn).
// Giữ nguyên đơn vị gốc, KHÔNG quy đổi mg/dL sang mmol/L (không tự sinh số).

import { OLD_MARK } from "./viet-y-old-metric.js";
import { hasReferenceKeyword, isSafeMeasuredMatch, stripReferenceParens } from "./viet-y-reference-guard.js";

const MAX_EXTRA = 3;
// Mỗi khoảng trắng chỉ đi kèm một thành phần phía sau, tránh backtracking chậm
const KEYWORD = "(?:Glucose(?:\\s*(?:huyết|máu))?|Đường\\s*huyết)";
const LABEL = "(?:(?:(?:khi|lúc)\\s*đói|đói)|sau\\s*ăn(?:\\s*(?:sáng|trưa|chiều|tối)(?![\\p{L}]))?(?:\\s*\\d\\s*(?:h|giờ|tiếng)(?![\\p{L}\\d]))?)";
const UNIT = "(?:mmol\\/l|mg\\/dl)";
// Số đo phải trọn vẹn: không cắt giữa số thập phân, không phải mốc giờ "2h", ngày/huyết áp "12/12" hay giờ "7:30"
const NUM = "\\d+(?:[.,]\\d+)?(?!\\d|[.,]\\d|[/:]\\d|\\s*(?:h|giờ|tiếng|phút)(?![\\p{L}\\d]))";
const VALUE_PREFIX = `(?:\\(?(${LABEL})\\)?\\s*)?(?:([:=]|là(?![\\p{L}]))\\s*)?(?:\\(viết tay\\)\\s*)?`;

const SEGMENT_RE = new RegExp(`${KEYWORD}(?:[^.\\n|]|\\.(?=\\d))*`, "gi");
// "chưa đạt đích: 8,4" là số đang đo
const MISSED_TARGET = "(?:(?:(?:chưa|không)\\s*đạt|vượt|trên)(?:\\s*mức)?\\s*đích\\s*)";
const DIRECT_RE = new RegExp(`${KEYWORD}\\s*(?:\\(?${LABEL}\\)?\\s*)?${MISSED_TARGET}?(?:[:=]\\s*)?(?:\\(viết tay\\)\\s*)?(${NUM})\\s*(${UNIT})?`, "iu");
const UNIT_VALUE_RE = new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(${UNIT})`, "gi");
const LABEL_RE = new RegExp(LABEL, "iu");
const SUFFIX_PAREN_RE = /^\s*\(([^()\n]{0,60})\)/;
const REF_PAREN_RE = /\([^()\n]{0,200}\)/g;
// Giá trị tiếp theo phải nằm ngay sau dấu ngăn cách; gặp chữ lạ thì dừng
const NEXT_RE = new RegExp(
  `^\\s*([,;|/]|-(?=\\s)|và(?![\\p{L}]))\\s*(?:${KEYWORD}\\s*)?${VALUE_PREFIX}(${NUM})(?:\\s*(${UNIT}))?`,
  "iu",
);
// Điểm kết thúc phần chữ đi theo một giá trị phụ
const CHUNK_END_RE = new RegExp(`[,;|]|\\.(?!\\d)|\\s\\/\\s|\\svà\\s|\\s-\\s(?=\\(?${LABEL})`, "iu");
// Từ tham chiếu bổ sung: đi kèm giá trị thì đó là ngưỡng chuẩn, không phải số đo
const EXTRA_REF_RE = /(?<![\p{L}])(?:ADA|IDF|chuẩn)(?![\p{L}])/iu;
// Giá trị đi kèm tên chất khác thì không phải glucose
const OTHER_ANALYTE_RE = /(?<![\p{L}])(?:Cholesterol|Triglycerid(?:es?)?|TG|mỡ\s*máu|HbA1c|LDL|HDL|Urea|Ur[eê]|Creatinine?|Acid\s*uric)(?![\p{L}\d])/iu;
// Ngoặc chỉ đánh giá mức độ thì vẫn giữ giá trị
const FLAG_PAREN_RE = /^\s*(?:cao|thấp|tăng|giảm|bất thường)\s*$/i;
// Sau giá trị đầu còn một giá trị khác: cắt tại đây để không lấy nhãn của giá trị sau
const NEXT_VALUE_CUT_RE = /(?:[,;|]|\s-\s)(?=(?:(?!\s-\s)[^,;|])*(?:\d\s*(?:mmol|mg|\()|[:=]\s*\d))/i;

// Chuẩn hóa nhãn về "đói", "sau ăn", "sau ăn sáng", "sau ăn 2h"; không nhận ra thì trả ""
function toLabel(text) {
  const found = String(text ?? "").match(LABEL_RE)?.[0];
  if (!found) return "";
  if (!/sau/i.test(found)) return "đói";
  const meal = found.match(/sáng|trưa|chiều|tối/i)?.[0].toLowerCase();
  const hours = found.match(/\d/)?.[0];
  return ["sau ăn", meal, hours && `${hours}h`].filter(Boolean).join(" ");
}

// Sau một số đã che, chỉ nhận số tiếp theo khi phần chen giữa toàn từ đã biết; gặp chữ lạ (chất khác) thì để trống
// Mỗi cụm chỉ khớp theo một cách để regex không chậm; "tăng/giảm" phải kèm còn/xuống/lên, vì "giảm 1,2" là mức chênh
const DAY_PART = "(?:sáng|trưa|chiều|tối)";
const GAP_LABEL = `(?:(?:(?:khi|lúc)\\s*)?đói|(?:trước|sau)\\s*ăn(?:\\s*${DAY_PART}(?![\\p{L}])(?!\\s*nay))?)`;
const GAP_WORD = [
  KEYWORD, GAP_LABEL, UNIT, `(?:hôm|${DAY_PART})\\s*nay`, "nay", "(?:(?:lần|đợt)(?:\\s*(?:tái\\s*)?khám)?|tuần|tháng)\\s*này", "bây\\s*giờ", "mới", "hiện(?:\\s*tại)?", "(?:lúc|khi)\\s*khám", "(?:(?:lúc|khi)\\s*)?tái\\s*khám", "ngày\\s*hôm\\s*nay", `buổi\\s*${DAY_PART}`, "nhịn\\s*(?:đói|ăn)", "chỉ\\s*còn", "đã(?=\\s*(?:tăng|giảm)\\s*(?:còn|xuống|lên))", "(?:tại|ở)\\s*phòng\\s*khám",
  "lúc\\s*(?=\\d)", `\\d{1,2}\\s*(?:h|giờ|tiếng)(?:\\s*\\d{2}(?![\\d.,]))?(?:\\s*${DAY_PART}(?![\\p{L}])(?!\\s*nay))?`, "xét\\s*nghiệm", "test\\s*nhanh",
  "(?:tăng|giảm)\\s*(?:còn|xuống|lên)", "kiểm\\s*tra", "kết\\s*quả", "mao\\s*mạch", "đo", "thử", "lại", "được", "là", "còn", "và", "viết\\s*tay",
].join("|");
const KNOWN_GAP_RE = new RegExp(`^(?:[\\s:=,;.()\\-–]|(?:${GAP_WORD})(?![\\p{L}]))*$`, "iu");
// Trước số đang xét có "hôm qua/trước" thì "buổi chiều", "trước ăn sáng", "7h sáng" (không có "hôm nay") có thể là chiều hôm đó: mơ hồ, để trống
const PAST_DAY_RE = /(?<![\p{L}])hôm\s*(?:qua|trước|kia)(?![\p{L}])/iu;
const BARE_PART_RE = new RegExp(`(?<!hôm\\s*nay[\\s,:]{0,3})(?:buổi|trước\\s*ăn|\\d\\s*(?:h|giờ)(?:\\s*\\d{2})?)\\s*${DAY_PART}(?![\\p{L}])(?!\\s*(?:hôm\\s*)?nay)`, "iu");

// Tìm giá trị đầu tiên an toàn (không phải số tham chiếu hay khoảng a - b)
// Nhãn đói/sau ăn đi liền sau số cũ ("9,0 mmol/L sau ăn, ...") là của số cũ
const OLD_TAIL_LABEL_RE = new RegExp(`^\\s*(?:${UNIT})?\\s*\\(?${LABEL}\\)?(?=\\s*[,;])`, "iu");

// Phần chữ được dùng tìm nhãn: bắt đầu sau số cũ cuối cùng đứng trước giá trị. Số cũ nằm trong ngoặc chỉ là ghi chú
function labelStart(segment, index) {
  const bare = segment.replace(/\([^()]*\)/g, (paren) => " ".repeat(paren.length));
  const mark = bare.slice(0, index).lastIndexOf(OLD_MARK);
  if (mark === -1) return 0;
  const after = segment.slice(mark + 3);
  return mark + 3 + (after.match(OLD_TAIL_LABEL_RE)?.[0].length ?? 0);
}

function pickFirst(segment, head) {
  const direct = segment.match(DIRECT_RE);
  if (direct && isSafeMeasuredMatch(segment, direct.index + direct[0].lastIndexOf(direct[1]), direct[1])) return direct;
  for (const match of segment.matchAll(UNIT_VALUE_RE)) {
    const before = segment.slice(0, match.index);
    const mark = before.lastIndexOf(OLD_MARK);
    const gap = mark === -1 ? "" : before.slice(mark + 3);
    if (!KNOWN_GAP_RE.test(gap) || (PAST_DAY_RE.test(head + before) && BARE_PART_RE.test(gap))) break;
    // Số cũ đo sau ăn mà số mới ghi "trước ăn": hai nhãn trái nhau, để trống
    if (/trước\s*ăn/i.test(gap) && /sau\s*ăn/i.test(before.slice(0, mark))) break;
    if (isSafeMeasuredMatch(segment, match.index, match[1])) return match;
  }
  return null;
}

// Đọc các giá trị sau giá trị đầu, trên dòng GỐC (còn nguyên ngoặc tham chiếu để loại giá trị chuẩn)
function readExtras(tail) {
  const extras = [];
  let rest = tail;
  while (extras.length < MAX_EXTRA) {
    const match = rest.match(NEXT_RE);
    if (!match) break;
    const [whole, separator, prefix, sign, value, unit = ""] = match;
    let after = rest.slice(whole.length);
    if (!unit && separator === "|") break; // sang ô khác thì bắt buộc có đơn vị
    // "3.9 mmol/L - 6.4 mmol/L" không nhãn đói/sau ăn là khoảng chuẩn, không phải số đo thứ hai
    if (/^[-–]$/.test(String(separator).trim()) && !toLabel(prefix)) break;
    // Không có đơn vị thì chỉ nhận khi ghi rõ "nhãn: số" và sau số hết ý
    if (!unit && !(prefix && sign && /^\s*(?:$|[,;|/.(-](?!\s*\d))/.test(after))) break;
    if (/^\s*[-–]\s*\d/.test(after)) break; // khoảng chuẩn a - b
    let label = toLabel(prefix);
    const paren = after.match(SUFFIX_PAREN_RE);
    const isNote = (text) => toLabel(text) || FLAG_PAREN_RE.test(text) || /^\s*viết tay\s*$/i.test(text);
    if (paren && !hasReferenceKeyword(paren[1]) && !EXTRA_REF_RE.test(paren[1]) && isNote(paren[1])) {
      label = label || toLabel(paren[1]);
      after = after.slice(paren[0].length);
    }
    // Theo sau còn ngoặc lạ hoặc chữ tham chiếu (WHO, BT, bình thường...) thì là số chuẩn, bỏ
    const end = after.search(CHUNK_END_RE);
    const chunk = end === -1 ? after : after.slice(0, end);
    if (chunk.includes("(") || hasReferenceKeyword(chunk) || EXTRA_REF_RE.test(chunk) || OTHER_ANALYTE_RE.test(chunk)) break;
    // Không có nhãn đói/sau ăn mà phía sau còn chữ lạ thì có thể là chất khác, bỏ
    if (!label && /\p{L}/u.test(chunk)) break;
    extras.push({ label, value, unit });
    rest = after;
  }
  return extras;
}

// Bỏ ngoặc tham chiếu và nhớ vị trí đã cắt để quy đổi ngược về chuỗi gốc
function stripWithMap(raw) {
  const cuts = [];
  let removed = 0;
  const text = raw.replace(REF_PAREN_RE, (seg, offset) => {
    if (stripReferenceParens(seg)) return seg;
    cuts.push([offset - removed, seg.length]);
    removed += seg.length;
    return "";
  });
  const toRaw = (index) => cuts.reduce((sum, [at, length]) => (at < index ? sum + length : sum), index);
  return { text, toRaw };
}

// Trả { glucose, glucoseExtra }: glucose giữ cấu trúc cũ (giá trị đầu), glucoseExtra là các giá trị sau
export function parsePhieuGlucose(entries, guard) {
  for (const entry of entries) {
    // Gộp khoảng trắng liên tiếp trước khi match để không bị chậm
    const source = String(entry.text ?? "").replace(/[ \t]+/g, " ");
    const { text, toRaw } = stripWithMap(source);
    let [found, picked] = [null, null];
    for (found of text.matchAll(SEGMENT_RE)) {
      // head: phần cùng dòng đứng trước đoạn đường huyết
      picked = pickFirst(found[0], text.slice(text.lastIndexOf("\n", found.index) + 1, found.index));
      // Chỉ tìm tiếp đoạn đường huyết sau khi đoạn này bị che vì là số cũ / số đích
      if (picked || !found[0].includes(OLD_MARK)) break;
    }
    if (!picked) continue;
    const segment = found[0];

    const valueEnd = picked.index + picked[0].trimEnd().length;
    // Lấy cả dòng (vượt qua dấu '|') để tìm giá trị phụ
    let tail = source.slice(toRaw(found.index + valueEnd)).split(/\r?\n/)[0];
    let ownParen = "";
    for (let paren = tail.match(SUFFIX_PAREN_RE); paren; paren = tail.match(SUFFIX_PAREN_RE)) {
      if (!hasReferenceKeyword(paren[1])) ownParen ||= paren[1];
      tail = tail.slice(paren[0].length);
    }
    const glucoseExtra = readExtras(tail);

    // Phần chữ của riêng giá trị đầu, không lẫn nhãn của giá trị sau
    const cut = segment.slice(valueEnd).search(NEXT_VALUE_CUT_RE);
    const own = cut === -1 ? segment : segment.slice(0, valueEnd + cut);
    const from = labelStart(segment, picked.index);
    const labelText = own.slice(from);
    let context;
    let isPostprandial;
    if (glucoseExtra.length > 0) {
      const before = segment.slice(from, picked.index + picked[0].lastIndexOf(picked[1]));
      context = toLabel(before) || toLabel(ownParen);
      isPostprandial = context.startsWith("sau ăn");
    } else {
      const ctxMatch = labelText.match(/\(([^)]+)\)/);
      isPostprandial = /sau\s*ăn/i.test(labelText);
      const fasting = /khi\s*đói|lúc\s*đói/i.test(labelText) ? "khi đói" : from > 0 ? toLabel(labelText) : "";
      const raw = ctxMatch ? ctxMatch[1].trim() : isPostprandial ? "sau ăn" : fasting;
      context = guard(hasReferenceKeyword(raw) || OTHER_ANALYTE_RE.test(raw) ? "" : raw, entry.source);
    }
    return { glucose: { value: picked[1], unit: picked[2] || "", context, isPostprandial }, glucoseExtra };
  }
  return { glucose: null, glucoseExtra: [] };
}
