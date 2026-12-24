// Che số đích / số cũ của đường huyết, nhịp tim, SpO2, pH, nhiệt độ trước khi các bộ đọc số chạy.
// Không đặt bộ từ mới: hỏi lại đúng luật số cũ của huyết áp (isOldBefore, isOldAfter). Huyết áp dạng a/b giữ luật riêng.

import { stripReferenceParens } from "./viet-y-reference-guard.js";
import { isOldAfter, isOldBefore } from "./viet-y-vitals-scope.js";
import { TAIL_RE } from "./viet-y-vitals-trust.js";

// Mỗi số bị che thành "‹x›" (x là một ký tự vùng riêng trỏ tới số gốc) để trả lại đúng nguyên văn cho ô chữ
export const OLD_MARK = "‹";
const FIRST_CODE = 0xe000;
const MARK_RE = /‹([\uE000-\uF8FF])›/g;

const METRIC = "(?:Glucose(?:\\s*(?:huyết|máu))?|Đường\\s*huyết|SpO[2₂]|pH(?:\\s*nước\\s*(?:tiểu|bọt))?|(?:nước\\s*(?:tiểu|bọt)\\s*)pH|Nhịp\\s*tim|Nhịp\\s*mạch|Mạch|HR|(?:Nhiệt\\s*(?:độ\\s*)?)?(?:Trán|(?:Lòng\\s*)?bàn\\s*(?:tay|chân))|(?:Đầu|Tay|Chân)(?=\\s*(?:\\([^()\\n]{0,30}\\)\\s*)?[:=])|Nhiệt\\s*độ(?:\\s*(?:Đầu|Tay|Chân))?)";
// "(Đầu|Tay|Chân) lần trước:" cũng là nhãn nhiệt độ
const HAS_METRIC_RE = new RegExp(`(?<![\\p{L}])(?:${METRIC}|(?:Đầu|Tay|Chân)(?![\\p{L}]))`, "iu");
const METRIC_RE = new RegExp(`(?<![\\p{L}])${METRIC}(?![\\p{L}])`, "giu");
// Nhãn đói / sau ăn đứng chen giữa chữ "đích" và con số
const MEAL_RE = /(?<![\p{L}])(?:(?:khi|lúc)\s*đói|đói|sau\s*ăn(?:\s*(?:sáng|trưa|chiều|tối)(?![\p{L}]))?(?:\s*\d\s*(?:h|giờ|tiếng)(?![\p{L}\d]))?)/giu;
const UNIT = "(?:mmol\\/l|mg\\/dl|%|°\\s*C|độ\\s*C|°|℃|l\\/p(?:h(?:út)?)?|lần\\/ph(?:út)?|bpm)";
const ONE = "(?:\\[\\d{1,3}(?:[.,]\\d{1,2})?\\?\\]|\\d{1,3}(?:[.,]\\d{1,2})?)";
// Cả khoảng "a - b" là một cụm: che một đầu thì đầu kia sẽ bị đọc thành số đo
const NUMBER_RE = new RegExp(
  `(?<![\\p{L}\\p{N}.,\\[])${ONE}(?![\\p{N}?]|[.,]\\d)(?:\\s*(?:${UNIT})?\\s*(?:[-–]|đến(?![\\p{L}])|tới(?![\\p{L}]))\\s*${ONE}(?![\\p{N}?]|[.,]\\d))?`,
  "giu",
);
const NOT_READING_RE = /^\s*(?:h|giờ|tiếng|phút|kg|cm|tuổi|ngày|tuần|tháng|năm|hôm|viên|mg(?!\/)|ml|lần(?!\s*\/))(?![\p{L}])|^:\d/iu;
const PAIR_BEFORE_RE = /\d{2,3}\s*\/\s*$/;
const PAIR_AFTER_RE = /^\s*\/\s*(?:\d{2,3}|\[)/;
const SEP_RE = /[;|]|[,.](?!\d)/g;
const SAME_LIST_RE = new RegExp(`^\\s*(?:${UNIT})?\\s*(?:[,;\\/]|và)?\\s*$`, "iu");
const HEAD_UNIT_RE = new RegExp(`^\\s*(?:${UNIT})?(?:\\s*\\(?${MEAL_RE.source}\\)?)?`, "iu");
// "..., lần trước nhịp tim 80": chữ cũ dẫn cho chỉ số đứng sau, không nói số đang xét
const LEADS_NEXT_RE = new RegExp(`(?:${TAIL_RE.source})\\s*(?:đo\\s*)?(?<![\\p{L}])${METRIC}`, "iu");
// Ngoặc chú thích ngay sau một số đo ("8,4 mmol/L (đích 6,0)") giữ nguyên để không đổi ghi chú
const NOTE_PAREN_RE = new RegExp(`\\d\\s*(?:${UNIT})?\\s*\\([^()]*$`, "iu");

const targetWord = (text) => text.replace(/\(\s*mục\s*tiêu\s*\)/giu, "(đích)");

function isOldNumber(line, start, end) {
  const before = line.slice(Math.max(0, start - 200), start);
  const lastSep = [...before.matchAll(SEP_RE)].at(-1);
  const cut = lastSep ? lastSep.index + 1 : 0;
  const clause = targetWord(before.slice(cut))
    .replace(METRIC_RE, "HA")
    .replace(MEAL_RE, " ")
    .replace(/của\s+(?:tôi|mình)(?![\p{L}])/giu, " ");
  const head = before.slice(0, cut) + clause;
  if (isOldBefore(head, head.length, true)) return true;
  let rest = stripReferenceParens(targetWord(line.slice(end, end + 160))).replace(HEAD_UNIT_RE, "");
  rest = rest.split(/[;|]|\.(?!\d)/)[0];
  const leads = rest.search(LEADS_NEXT_RE);
  return isOldAfter(leads === -1 ? rest : rest.slice(0, leads), 0);
}

function maskLine(line, olds) {
  const metricAt = line.search(HAS_METRIC_RE);
  if (metricAt === -1) return line;
  let [out, copied, oldEnd] = ["", 0, null];
  for (const match of line.matchAll(NUMBER_RE)) {
    const start = match.index;
    const end = start + match[0].length;
    if (start < metricAt) continue;
    const before = line.slice(Math.max(0, start - 80), start);
    const after = line.slice(end, end + 12);
    if (NOT_READING_RE.test(after) || PAIR_BEFORE_RE.test(before) || PAIR_AFTER_RE.test(after) || NOTE_PAREN_RE.test(before)) continue;
    const old = (oldEnd !== null && SAME_LIST_RE.test(line.slice(oldEnd, start))) || isOldNumber(line, start, end);
    oldEnd = old ? end : null;
    if (!old) continue;
    const code = String.fromCharCode(FIRST_CODE + Math.min(olds.length, 6399));
    olds.push(match[0]);
    out += `${line.slice(copied, start)}‹${code}›`;
    copied = end;
  }
  return out + line.slice(copied);
}

// Trả văn bản đã che; không có số cũ / số đích thì giữ nguyên từng ký tự. olds nhận các số gốc theo thứ tự che
export function maskOldValues(text, olds = []) {
  return String(text ?? "").split("\n").map((line) => maskLine(line, olds)).join("\n");
}

// Trả số gốc vào mọi ô chữ của kết quả (ghi chú, sóng, nhãn...) để dấu che không bao giờ lộ ra bản nháp
export function restoreOldValues(value, olds) {
  if (typeof value === "string") return value.replace(MARK_RE, (_, code) => olds[code.charCodeAt(0) - FIRST_CODE] ?? "");
  if (Array.isArray(value)) return value.map((item) => restoreOldValues(item, olds));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, restoreOldValues(item, olds)]));
  return value;
}
