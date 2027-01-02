// Kiểm tra ngữ cảnh lời nói quanh mốc số đo: số cũ, số của người khác, câu điều kiện/lời dặn và dấu hiệu loại ngay sau số.
// Hàm thuần, duyệt tuyến tính trong cửa sổ ngắn (<= 12 từ) để không chậm trên văn bản dài.

import { endsClause, isNumberToken, parseNumberAt } from "./viet-y-spoken-number.js";

const OLD_PHRASES = [
  ["lần", "trước"], ["lần", "khám", "trước"], ["hôm", "qua"], ["hôm", "trước"], ["hôm", "kia"],
  ["tối", "qua"], ["đêm", "qua"], ["sáng", "qua"], ["chiều", "qua"],
  ["tuần", "trước"], ["tuần", "rồi"], ["tháng", "trước"], ["tháng", "rồi"],
  ["năm", "ngoái"], ["trước", "đây"], ["hồi", "trước"], ["đợt", "trước"], ["ở", "nhà"],
];
const NOW_PHRASES = [["hôm", "nay"], ["bây", "giờ"], ["hiện", "tại"], ["lúc", "này"], ["nay"]];
const COND_PHRASES = [["nếu"], ["khi", "nào"], ["hễ"], ["lỡ"], ["dặn"], ["mục", "tiêu"]];

// Từ đệm cho phép giữa từ chỉ người nhà và vị trí đo trong cùng vế (không qua dấu phẩy/chấm)
const OTHER_SINGLE_FILLER = new Set(["bn", "của", "cháu", "em", "đo", "có", "thì", "bị", "là"]);
const OTHER_PAIR_FILLERS = [["bệnh", "nhân"], ["hôm", "nay"]];
const SELF_SUBJECT_PHRASES = [["bệnh", "nhân"], ["bn"], ["hôm", "nay"]];
const SIMPLE_RELATIVES = new Set(["mẹ", "bố", "vợ", "chồng"]);
const NOT_FATHER_BEFORE = new Set(["thứ", "lần", "độ"]);
const POST_OLD_LINK = new Set(["đo", "lúc", "vào", "từ"]);
const HAND_SIDES = new Set(["trái", "phải", "t", "p"]);

// Kiểm tra tại vị trí j có một số huyết áp đọc được (160/100, "160 trên 100"...) không
function isReadableBpAt(tokens, j) {
  const slash = tokens[j]?.w.match(/^(\d{2,3})\/(\d{2,3})$/);
  if (slash) {
    const [sys, dia] = [Number(slash[1]), Number(slash[2])];
    return sys >= 70 && sys <= 260 && dia >= 30 && dia <= 150 && sys > dia;
  }
  const a = parseNumberAt(tokens, j);
  if (!a || endsClause(tokens[a.next - 1]) || !["trên", "/"].includes(tokens[a.next]?.w)) return false;
  const b = parseNumberAt(tokens, a.next + 1);
  return Boolean(b && a.value >= 70 && a.value <= 260 && b.value >= 30 && b.value <= 150 && a.value > b.value);
}

// Khớp cụm từ liền nhau không bị dấu ngắt câu/phẩy chen giữa
export const startsWith = (tokens, i, words) =>
  words.every((w, k) => tokens[i + k]?.w === w && (k === words.length - 1 || !endsClause(tokens[i + k])));

// Tìm đầu cửa sổ tối đa maxBack từ trước anchorIdx trong cùng một câu (dấu chấm/. ; ! ? ngắt câu, dấu phẩy không ngắt)
function sentenceWindowStart(tokens, anchorIdx, maxBack = 12) {
  const min = Math.max(0, anchorIdx - maxBack);
  let start = anchorIdx;
  for (let j = anchorIdx - 1; j >= min; j--) {
    if (tokens[j].stop) break;
    start = j;
  }
  return start;
}

// "2 tháng rồi" / "ba tuần rồi" có số đứng ngay trước là thời gian bệnh, không phải số đo cũ
const isDurationPhrase = (tokens, j, phrase) =>
  phrase.length === 2 && phrase[1] === "rồi" && (phrase[0] === "tháng" || phrase[0] === "tuần")
  && j > 0 && !endsClause(tokens[j - 1]) && isNumberToken(tokens[j - 1].w);

// Vị trí kết thúc lớn nhất của một danh sách cụm trong khoảng [from, to)
function lastPhraseEnd(tokens, from, to, phrases, skipDuration = false) {
  let last = -1;
  for (let j = from; j < to; j++) {
    for (const p of phrases) {
      if (j + p.length <= to && startsWith(tokens, j, p)) {
        if (skipDuration && isDurationPhrase(tokens, j, p)) continue;
        const end = j + p.length - 1;
        if (end > last) last = end;
      }
    }
  }
  return last;
}

// Số cũ: trong 12 từ trước vị trí đo (cùng câu) có cụm số cũ và chưa có từ hiện tại đứng sau nó
export function isOldContext(tokens, anchorIdx) {
  const start = sentenceWindowStart(tokens, anchorIdx, 12);
  const oldEnd = lastPhraseEnd(tokens, start, anchorIdx, OLD_PHRASES, true);
  if (oldEnd === -1) return false;
  return oldEnd > lastPhraseEnd(tokens, start, anchorIdx, NOW_PHRASES);
}

// Số của người khác: chỉ tính khi từ chỉ người nhà đứng liền trước vị trí đo (cùng vế),
// chỉ cách bởi từ đệm cho phép; "ba" chỉ tính khi đi với "bệnh nhân"/"bn"/"của" và không sau "thứ"/"lần"/"độ"/số
export function isOtherPersonContext(tokens, anchorIdx) {
  let k = anchorIdx;
  while (k > 0 && !endsClause(tokens[k - 1])) {
    if (k >= 2 && !endsClause(tokens[k - 2]) && OTHER_PAIR_FILLERS.some(([a, b]) => tokens[k - 2].w === a && tokens[k - 1].w === b)) {
      k -= 2;
      continue;
    }
    if (OTHER_SINGLE_FILLER.has(tokens[k - 1].w)) { k -= 1; continue; }
    break;
  }
  if (k <= 0 || endsClause(tokens[k - 1])) return false;
  const w = tokens[k - 1].w;
  if (SIMPLE_RELATIVES.has(w)) return true;
  if (w === "nhà" && k >= 2 && !endsClause(tokens[k - 2]) && tokens[k - 2].w === "người") return true;
  if (w === "ba") {
    const prev = k >= 2 && !endsClause(tokens[k - 2]) ? tokens[k - 2].w : "";
    if (NOT_FATHER_BEFORE.has(prev) || isNumberToken(prev)) return false;
    return prev === "của" || startsWith(tokens, k, ["bệnh", "nhân"]) || tokens[k]?.w === "bn" || tokens[k]?.w === "của";
  }
  return false;
}

// "huyết áp cao" / "huyết áp thấp" là tiền sử, chỉ thôi coi là tiền sử khi cùng vế có tên tay hoặc số huyết áp đọc được
export function isBpHistory(tokens, afterKw) {
  if (afterKw >= tokens.length || endsClause(tokens[afterKw - 1])) return false;
  const w = tokens[afterKw].w;
  if (w !== "cao" && w !== "thấp") return false;
  if (endsClause(tokens[afterKw])) return true;
  for (let j = afterKw + 1; j < tokens.length; j++) {
    if (startsWith(tokens, j, ["huyết", "áp"]) || tokens[j].w === "ha") return true;
    if ((tokens[j].w === "tay" || tokens[j].w === "bên") && !endsClause(tokens[j]) && HAND_SIDES.has(tokens[j + 1]?.w)) return false;
    if (isReadableBpAt(tokens, j)) return false;
    if (endsClause(tokens[j])) return true;
  }
  return true;
}

// Người nhà đứng ngay sau "huyết áp"/"ha" ("huyết áp của mẹ bệnh nhân, tay trái 160/100", "huyết áp của mẹ cao, tay trái 160/100"):
// trả { end, bareHandOnly } để chặn mốc tay nối tiếp trong cùng câu; null nếu không khớp hoặc kết thúc câu ngay sau đó.
// Nếu ngay sau là "cao"/"thấp" không kèm số huyết áp/tên tay (tiền sử), bareHandOnly = true để chỉ chặn mốc tay đứng một mình.
export function otherPersonAfterBpEnd(tokens, afterKw) {
  if (afterKw >= tokens.length || endsClause(tokens[afterKw - 1])) return null;
  let k = afterKw;
  const hasCua = tokens[k].w === "của" && !endsClause(tokens[k]);
  if (hasCua) k++;
  let end = -1;
  const w = tokens[k]?.w;
  if (SIMPLE_RELATIVES.has(w)) end = k + 1;
  else if (startsWith(tokens, k, ["người", "nhà"])) end = k + 2;
  else if (w === "ba" && (hasCua || (!endsClause(tokens[k]) && (startsWith(tokens, k + 1, ["bệnh", "nhân"]) || tokens[k + 1]?.w === "bn" || tokens[k + 1]?.w === "của")))) {
    end = k + 1;
  }
  if (end === -1) return null;
  if (!endsClause(tokens[end - 1])) {
    if (tokens[end]?.w === "của" && !endsClause(tokens[end])) end++;
    if (startsWith(tokens, end, ["bệnh", "nhân"])) end += 2;
    else if (tokens[end]?.w === "bn") end += 1;
  }
  if (tokens[end - 1]?.stop) return null;
  return { end, bareHandOnly: isBpHistory(tokens, end) };
}

// Sau khi một tay đã bị bỏ vì là số của người nhà, tay nối tiếp trong cùng câu (quét tối đa 40 từ) cũng bị bỏ
// trừ khi sang câu mới (dấu chấm) hoặc có "bệnh nhân"/"bn"/"hôm nay" đứng lại làm chủ ngữ
export function isContinuedOtherPerson(tokens, fromIdx, anchorIdx) {
  if (fromIdx < 0 || fromIdx > anchorIdx || anchorIdx - fromIdx > 40) return false;
  for (let j = fromIdx; j < anchorIdx; j++) {
    if (tokens[j].stop) return false;
  }
  return lastPhraseEnd(tokens, fromIdx, anchorIdx, SELF_SUBJECT_PHRASES) === -1;
}

// Câu điều kiện / lời dặn / mục tiêu: trong 12 từ trước vị trí đo (cùng câu) có từ khóa, hoặc "khi" đứng ngay trước vị trí đo
export function isConditionalContext(tokens, anchorIdx) {
  if (anchorIdx > 0 && !endsClause(tokens[anchorIdx - 1]) && tokens[anchorIdx - 1].w === "khi") return true;
  const start = sentenceWindowStart(tokens, anchorIdx, 12);
  return lastPhraseEnd(tokens, start, anchorIdx, COND_PHRASES) !== -1;
}

// Dấu hiệu đứng ngay sau số làm mất hiệu lực số đo: "thì" (trừ khi theo sau là vị trí đo khác),
// "phải không", hoặc cụm số cũ đứng cùng vế ngay sau số (kể cả khi kẹp giữa hai số không có dấu phẩy)
export function isPostNumberInvalid(tokens, afterNum, isOtherAnchorAt) {
  if (afterNum >= tokens.length || tokens[afterNum - 1]?.stop) return false;
  if (tokens[afterNum].w === "thì") return tokens[afterNum].stop || !isOtherAnchorAt?.(afterNum + 1);
  if (startsWith(tokens, afterNum, ["phải", "không"])) return true;
  if (endsClause(tokens[afterNum - 1])) return false;

  let k = afterNum;
  if (POST_OLD_LINK.has(tokens[k].w) && !endsClause(tokens[k])) k++;
  return OLD_PHRASES.some((p) => startsWith(tokens, k, p));
}
