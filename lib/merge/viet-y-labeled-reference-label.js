// Tìm nhãn tham chiếu trên một dòng (đã gộp khoảng trắng) và xác định số nào thuộc nhãn đó.
import { LEAD_VALUE_RE, TAIL_UNIT_RE, VALUE_RE } from "./viet-y-labeled-reference-value.js";

// Ngoặc chỉ được gồm đúng cụm nhãn (xét sau khi bỏ dấu); "(BT)", "(viết tay)"... không tính.
// "tham khảo" dạng nhãn đã được viet-y-reference-word.js đổi thành "tham chiếu" trước khi tới đây
const LABEL_WORDS_RE = /^(?:(?:(?:so|gia tri|chi so|tri so) )?tham chieu(?: who)?(?: (?:19|20)\d\d)?(?: (?:cho )?(?:nguoi (?:lon|gia|cao tuoi)|nam|nu|tre em))?|ref|reference)$/;
const PAREN_RE = /\(([^()\n]{0,40})\)/g;
// Nhãn viết trần (ngoài ngoặc), vd "Tham chiếu HA: 126/78"
const BARE_RE = /(?<![\p{L}])(?:(?:(?:số|giá trị|chỉ số|trị số) )?tham chi[ếê]u(?: WHO)?(?: (?:19|20)\d\d)?)(?![\p{L}\p{N}])/giu;
export const WINDOW = 80;

// Từ khóa chỉ số; kind rỗng là chất khác (không phải 4a–4d). Cho phép ngoặc nhãn chen trước dấu ":"
const BEFORE_SIGN = "(?=\\s*(?:\\([^()\\n]{0,40}\\)\\s*)?";
const KIND_KEYWORDS = [
  ["bp", "Áp\\s*huyết|Huyết\\s*áp|HA(?![\\p{L}])"],
  ["hr", "Nhịp\\s*tim|Nhịp\\s*mạch|Mạch|HR(?![\\p{L}])"],
  ["spo2", "SpO[2₂]"],
  ["phUrine", "pH\\s*nước\\s*tiểu|nước\\s*tiểu\\s*pH"],
  ["phSaliva", "pH\\s*nước\\s*bọt|nước\\s*bọt\\s*pH"],
  ["glucose", "Glucose|Đường\\s*huyết"],
  ["forehead", `Trán|Đầu${BEFORE_SIGN}[:=|])`],
  ["palm", `(?:Lòng\\s*)?bàn\\s*tay|Tay${BEFORE_SIGN}[:=])`],
  ["sole", `(?:Lòng\\s*)?bàn\\s*chân|Chân${BEFORE_SIGN}[:=])`],
  ["", "Cholesterol|Triglycerid|TG(?![\\p{L}])|HbA1c|LDL|HDL|Ur[eê]|Creatinin|Acid\\s*uric|Kali|Natri|Canxi"],
];
const KEYWORDS = KIND_KEYWORDS.map(([, p]) => p).join("|");
export const KEYWORD_RE = new RegExp(`(?<![\\p{L}])(?:${KIND_KEYWORDS.map(([, p]) => `(${p})`).join("|")})`, "giu");
export const keywordKind = (match) => KIND_KEYWORDS[match.slice(1).findIndex(Boolean)][0];
export const SIDE_RE = /(?<![\p{L}\p{N}])(?:(trái|phải)(?![\p{L}])|([TP])(?=\s*(?:\)\s*|\([^()\n]{0,40}\)\s*)?[:=])|(?<=(?:tay|chân)\s*)([TP])(?![\p{L}]))/giu;

// Sau nhãn đặt trước: tùy chọn vài từ khóa/bên, rồi số; không có từ khóa thì bắt buộc có ":" hoặc "="
const MEAL = "(?:(?:(?:khi|lúc) )?đói|sau ăn(?: (?:sáng|trưa|chiều|tối))?(?: ?\\d ?(?:h|giờ|tiếng))?)";
const NAME = `(?:(?:${KEYWORDS}|${MEAL}|huyết|máu|tay|chân|trái|phải|T|P)(?![\\p{L}]) ?){0,4}`;
// Giữa dấu ":" và số còn có thể có "(viết tay)", bên, nhãn đói/sau ăn, "là/từ/dưới..."
const FILLER = `(?:\\(viết tay\\) ?)?(?:(?:${KEYWORDS})(?![\\p{L}]) ?[:=]? ?)?(?:(?:(?:tay )?(?:trái|phải|T|P)|${MEAL}) ?[:=]? ?)?(?:(?:là|từ|khoảng|dưới|trên) )?`;
const LEAD_SIGN_RE = new RegExp(`^ ?${NAME}[:=] ?${FILLER}`, "iu");
const UNSIGNED_RE = new RegExp(`^ ?${NAME}`, "iu");
// Sau "số, (tham chiếu)": hết mục thì nhãn thuộc số trước; là tên chỉ số thì thuộc mục sau; còn lại là mơ hồ
const ITEM_END_RE = /^ ?(?:$|[|;(]|[.,](?! ?(?:[<>≤≥]=? ?)?\d))/;
const NEXT_ITEM_RE = new RegExp(`^[ ,;.\\-–]*(?:${KEYWORDS})`, "iu");
// Cặp trái/phải: ngay sau số thứ nhất là dấu ngăn rồi bên còn lại (không chen chữ nào khác)
const PAIR_RE = /^(?: ?[,;|/.\-–] ?| )(?:tay )?(trái|phải|T|P)(?![\p{L}]) ?[:=]? ?/iu;
const SIDE_WORD_RE = /(?<![\p{L}\p{N}/])(?:trái|phải|T|P)(?![\p{L}])/giu;
const toSide = (word) => (/^t/i.test(word) ? "T" : "P");
// Nhãn sau cả cặp: đúng một từ khóa chung, rồi "bên số, bên số" liền nhau, không chen chữ nào khác
const SIDE_ITEM = "(?:tay )?(trái|phải|T|P)(?![\\p{L}]) ?[:=]? ?(?:\\(viết tay\\) ?)?";
const SHARED_HEAD_RE = new RegExp(
  `(?<![\\p{L}])(?:(${KIND_KEYWORDS[0][1]})|Nhịp\\s*tim|Nhịp\\s*mạch|Mạch|HR) ?[:=]? ?(?:\\(viết tay\\) ?)?${SIDE_ITEM}(\\d{2,3}(?: ?\\/ ?(?:\\d{2,3}|\\[\\d{2,3}\\?\\]))?|\\[\\d{2,3}\\?\\])(?: ?(mm ?hg|l\\/p|bpm|lần\\/ph(?:út)?))?(?: ?[,;|/\\-–] ?| )${SIDE_ITEM}$`,
  "iu",
);
// Nhãn trần chỉ nhận khi đứng đầu mục hoặc ngay sau tên chỉ số (tránh "chưa có tham chiếu ...")
const BARE_HEAD_RE = new RegExp(`(?:^|[|;,.•*:\\-–]|(?<![\\p{L}])(?:${KEYWORDS}|huyết|máu|tay|chân|trái|phải|T|P)) ?$`, "iu");

const stripAccent = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().trim();
const isParenLabel = (inner) => LABEL_WORDS_RE.test(stripAccent(inner));

// Bỏ mọi nhãn khỏi đoạn chen giữa từ khóa và số trước khi xét "có chữ lạ không"
export const stripLabels = (gap) => gap.replace(PAREN_RE, (p, inner) => (isParenLabel(inner) ? " " : p)).replace(BARE_RE, " ");

// Liệt kê vị trí nhãn theo thứ tự; nhãn trần nằm trong ngoặc ("(Tham chiếu: 126/78)") giữ hành vi cũ
function findLabels(line) {
  const labels = [...line.matchAll(PAREN_RE)]
    .filter((m) => isParenLabel(m[1]))
    .map((m) => ({ at: m.index, end: m.index + m[0].length, paren: true }));
  let [depth, pos] = [0, 0];
  for (const m of line.matchAll(BARE_RE)) {
    for (; pos < m.index; pos++) depth = line[pos] === "(" ? depth + 1 : line[pos] === ")" ? Math.max(0, depth - 1) : depth;
    if (depth || !BARE_HEAD_RE.test(line.slice(Math.max(0, m.index - 30), m.index))) continue;
    labels.push({ at: m.index, end: m.index + m[0].length, paren: false });
  }
  return labels.sort((a, b) => a.at - b.at);
}

// Đầu mục chứa nhãn: bên trái/phải chỉ lấy trong cùng mục
function itemStart(line, label) {
  const from = Math.max(0, label.at - WINDOW);
  const cut = [...line.slice(from, label.at).matchAll(/[|;]|[,.](?!\d)/g)].at(-1);
  return cut ? from + cut.index : from;
}

// Số đứng ngay sau nhãn (qua ":" hoặc "=")
function leadingHit(line, label) {
  const after = line.slice(label.end, label.end + WINDOW);
  const sign = after.match(LEAD_SIGN_RE);
  const hit = sign && after.slice(sign[0].length).match(LEAD_VALUE_RE);
  if (!hit) return null;
  const start = label.end + sign[0].length;
  return { start, end: start + hit[0].length, value: hit[1], unit: hit[2] || "", listed: true, sideFrom: itemStart(line, label) };
}

// "HA (tham chiếu) 126/78" (thiếu ":"): không chắc nên chỉ chặn số đó khỏi số đo, không khẳng định là tham chiếu
function unsignedHit(line, label) {
  const after = line.slice(label.end, label.end + WINDOW);
  const skip = after.match(UNSIGNED_RE)[0].length;
  const hit = after.slice(skip).match(LEAD_VALUE_RE);
  if (!hit) return null;
  const start = label.end + skip;
  return { start, end: start + hit[0].length, value: hit[1], unit: hit[2] || "", listed: false, sideFrom: itemStart(line, label) };
}

// Nhãn đứng trước một cặp: số thứ nhất có ghi bên thì số của bên còn lại, cùng dạng, cũng là tham chiếu
function pairHit(line, first) {
  const after = line.slice(first.end, first.end + WINDOW);
  const link = after.match(PAIR_RE);
  const hit = link && toSide(link[1]) !== first.side && after.slice(link[0].length).match(LEAD_VALUE_RE);
  if (!hit) return null;
  const [unit, firstUnit] = [hit[2] || "", first.unit];
  // Khác dạng (huyết áp với số đơn) hoặc khác đơn vị là chỉ số khác
  if (hit[1].includes("/") !== first.value.includes("/")) return null;
  if (unit && (firstUnit ? unit.toLowerCase() !== firstUnit.toLowerCase() : unit === "%")) return null;
  const start = first.end + link[0].length;
  return { ...first, start, end: first.end + link[0].length + hit[0].length, value: hit[1], unit, side: toSide(link[1]) };
}

// "HA T: 126/78, P: 120/80 (tham chiếu)": số đứng trước, khác bên, cùng dạng cũng là tham chiếu
function sharedHit(line, second) {
  const from = Math.max(0, second.start - WINDOW);
  const m = line.slice(from, second.start).match(SHARED_HEAD_RE);
  if (!m) return null;
  const [, bpWord, firstWord, value, unit = "", secondWord] = m;
  const isBp = Boolean(bpWord);
  if (toSide(firstWord) === toSide(secondWord) || value.includes("/") !== isBp || second.value.includes("/") !== isBp) return null;
  const start = from + m.index + m[0].indexOf(value);
  second.side = toSide(secondWord);
  return { start, value, unit, listed: second.listed, sideFrom: 0, side: toSide(firstWord) };
}

// Trả các số thuộc nhãn tham chiếu, theo thứ tự trên dòng. listed=false: chỉ chặn khỏi số đo, không liệt kê
export function findReferenceHits(line) {
  const hits = [];
  let done = 0;
  for (const label of findLabels(line)) {
    if (label.at < done) continue;
    const lead = leadingHit(line, label);
    const from = Math.max(done, label.at - WINDOW);
    let before = line.slice(from, label.at);
    // Dấu ",", ";", ".", "-" chen giữa số và nhãn
    const punct = before.match(/ ?[,;.\-–] ?$/);
    if (punct) before = before.slice(0, punct.index);
    const rest = line.slice(label.end, label.end + 40).replace(TAIL_UNIT_RE, "");
    // Có dấu câu chen giữa thì không được kéo nhãn của mục sau về số của mục trước
    const forNext = punct && (lead || (!ITEM_END_RE.test(rest) && NEXT_ITEM_RE.test(rest)));
    const post = label.paren && !forNext ? before.match(VALUE_RE) : null;
    if (post) {
      let [end, unit] = [label.end, post[2] || ""];
      const tail = !unit && line.slice(end, end + 12).match(TAIL_UNIT_RE);
      if (tail) { unit = tail[0].trim(); end += tail[0].length; }
      // Mơ hồ ("126/78, (tham chiếu) 115/74"): chỉ chặn khỏi số đo, không khẳng định là tham chiếu
      const listed = !punct || ITEM_END_RE.test(line.slice(end, end + 40));
      const hit = { start: from + post.index, value: post[1], unit, listed, sideFrom: 0 };
      const first = sharedHit(line, hit);
      hits.push(...(first && first.start >= done ? [first] : []), hit);
      done = end;
      continue;
    }
    const next = lead || (label.paren ? unsignedHit(line, label) : null);
    if (next) {
      const word = line.slice(next.sideFrom, next.start).match(SIDE_WORD_RE)?.at(-1);
      if (word) next.side = toSide(word);
      const second = word && pairHit(line, next);
      hits.push(next, ...(second ? [second] : []));
      done = (second || next).end;
    }
  }
  return hits;
}
