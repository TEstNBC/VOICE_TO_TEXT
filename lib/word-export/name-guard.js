// Che tên người sau nhãn ("Họ tên", "Người bệnh", "Tên", "BN"...), kể cả không có dấu hai chấm hay IN HOA.
// Nhãn mạnh ẩn 1–6 từ viết hoa; nhãn yếu cần họ rõ ràng (>= 2 từ) hoặc họ trùng từ thường (>= 3 từ + tên đệm).

import {
  AMBIGUOUS_SURNAMES, CASE_CODE_RE, CLEAR_SURNAMES, CLINICAL_WORDS, CON_SUB_WORDS, HONORIFIC_WORDS,
  HSPACE_CHARS, KINSHIP_WORDS, LA_CONNECTOR_RE, LABEL_RE, LOWER_START_RE, MIDDLE_NAMES, NAME_TOKEN_RE,
  NON_NAME_PAIRS, NON_NAME_THI_PAIRS, OPEN_WRAP_CHARS, PLAIN_WORD_RE, SEP_PUNCT_CHARS,
  SINGLE_INITIAL_DOT_RE, SINGLE_LETTER_RE, VAN_THI_WORDS, VIET_SURNAMES,
} from "./name-guard-words.js";

export const MASKED_NAME_TOKEN = "[đã ẩn]";

const MAX_NAME_WORDS = 6;

const skipSpaces = (text, pos) => {
  let i = pos;
  while (i < text.length && HSPACE_CHARS.has(text[i])) i += 1;
  return i;
};

// Đọc tối đa 2 cụm dấu ngăn; phân biệt đúng một dấu "."/"," với chuỗi nhiều dấu chấm ("....")
function consumePunctStep(text, pos) {
  let i = pos;
  let count = 0;
  let hasDotOrComma = false;
  let singleDotOrComma = false;
  for (; count < 2 && i < text.length && SEP_PUNCT_CHARS.has(text[i]); count += 1) {
    const ch = text[i];
    if (ch === "." || ch === ",") hasDotOrComma = true;
    if (ch === ".") {
      const dotStart = i;
      while (i < text.length && text[i] === ".") i += 1;
      singleDotOrComma = count === 0 && i - dotStart === 1;
    } else {
      singleDotOrComma = count === 0 && ch === ",";
      i += 1;
    }
    i = skipSpaces(text, i);
  }
  return { pos: i, hasPunct: i > pos, hasDotOrComma, singleDotOrComma: count === 1 && singleDotOrComma };
}

// Đọc phần ngăn cách sau nhãn: khoảng trắng ngang, dấu ngăn (":", "=", gạch, ".", ",", "/"), "là" và ngoặc/nháy mở
function consumeSeparator(text, start) {
  let { pos, hasPunct: hasFirst, hasDotOrComma, singleDotOrComma } = consumePunctStep(text, skipSpaces(text, start));
  let hasSep = pos > start || hasFirst;
  if (hasSep) {
    LA_CONNECTOR_RE.lastIndex = pos;
    const la = LA_CONNECTOR_RE.exec(text);
    if (la) {
      const afterLa = la.index + la[0].length;
      const nextPos = skipSpaces(text, afterLa);
      if (nextPos > afterLa || (afterLa < text.length && (SEP_PUNCT_CHARS.has(text[afterLa]) || OPEN_WRAP_CHARS.has(text[afterLa])))) {
        const after = consumePunctStep(text, nextPos);
        pos = after.pos;
        hasDotOrComma = hasDotOrComma || after.hasDotOrComma;
        singleDotOrComma = after.singleDotOrComma;
      }
    }
  }
  if (pos < text.length && OPEN_WRAP_CHARS.has(text[pos])) {
    hasSep = true;
    pos = skipSpaces(text, pos + 1);
  }
  return hasSep ? { pos, hasDotOrComma, singleDotOrComma } : null;
}

// Cho phép một từ xưng hô (và từ chỉ quan hệ sau nhãn người nhà, gồm "con trai"/"con gái") chen giữa nhãn và tên
function readHonorific(text, pos, allowKinship = false) {
  PLAIN_WORD_RE.lastIndex = pos;
  const m = PLAIN_WORD_RE.exec(text);
  if (!m) return null;
  const [word, lower] = [m[0], m[0].toLowerCase()];
  let next = m.index + word.length;
  let isLower = word === lower;
  if (allowKinship && lower === "con") {
    const sp = skipSpaces(text, next);
    PLAIN_WORD_RE.lastIndex = sp;
    const m2 = sp > next ? PLAIN_WORD_RE.exec(text) : null;
    if (m2 && CON_SUB_WORDS.has(m2[0].toLowerCase())) {
      next = m2.index + m2[0].length;
      isLower = isLower && m2[0] === m2[0].toLowerCase();
    }
  } else if (!HONORIFIC_WORDS.has(lower) && !(allowKinship && KINSHIP_WORDS.has(lower))) return null;
  const hasClosingParen = next < text.length && text[next] === ")";
  if (hasClosingParen) next += 1;
  const hasPunctAfter = hasClosingParen || (next < text.length && (SEP_PUNCT_CHARS.has(text[next]) || OPEN_WRAP_CHARS.has(text[next])));
  const sep = consumeSeparator(text, next);
  if (!sep || sep.pos >= text.length) return null;
  return { nextPos: sep.pos, isLower, hasPunctAfter, hasDotOrComma: sep.hasDotOrComma, singleDotOrComma: sep.singleDotOrComma };
}

const tokenParts = (word) => word.replace(/\./g, "").split("-").filter(Boolean).map((p) => p.toLowerCase());
const isClinicalToken = (word) => tokenParts(word).some((part) => CLINICAL_WORDS.has(part));

// Đọc 1..6 từ viết hoa hợp lệ sau dấu ngăn; xử lý mã ca, "Văn"/"Thị", trả chữ "cao", nhãn mạnh 1 từ và họ trùng từ thường
function findNameEnd(text, start, { isStrong, usedDotOrComma, singleDotOrComma }) {
  const rawTokens = [];
  let cursor = start;
  while (rawTokens.length < MAX_NAME_WORDS + 1) {
    CASE_CODE_RE.lastIndex = cursor;
    if (CASE_CODE_RE.test(text)) break;
    NAME_TOKEN_RE.lastIndex = cursor;
    const m = NAME_TOKEN_RE.exec(text);
    if (!m) break;
    rawTokens.push({ word: m[0], end: m.index + m[0].length });
    const nextCursor = skipSpaces(text, m.index + m[0].length);
    if (nextCursor === m.index + m[0].length) break;
    cursor = nextCursor;
  }
  if (rawTokens.length === 0) return -1;

  // Họ + "Văn"/"Thị" + từ viết hoa: luôn là tên, miễn kiểm tra lâm sàng ở từ 1 và 3 (trừ "thị lực"/"thị giác"/"thị trường")
  const firstPart = tokenParts(rawTokens[0].word)[0] ?? "";
  const secondWord = rawTokens[1]?.word.toLowerCase() ?? "";
  const thirdPart = tokenParts(rawTokens[2]?.word ?? "")[0] ?? "";
  const hasVanThi = rawTokens.length >= 3 && VAN_THI_WORDS.has(secondWord) && VIET_SURNAMES.has(firstPart)
    && !NON_NAME_THI_PAIRS.has(`${secondWord} ${thirdPart}`);
  const tokens = [];
  let stoppedByClinical = false;
  for (let i = 0; i < rawTokens.length; i += 1) {
    const tok = rawTokens[i];
    if (!(hasVanThi && (i === 0 || i === 2)) && isClinicalToken(tok.word)) {
      stoppedByClinical = true;
      break;
    }
    if (tokens.length === MAX_NAME_WORDS) break;
    tokens.push(tok);
  }
  if (stoppedByClinical && tokens.length > 0 && tokens[tokens.length - 1].word.toLowerCase() === "cao") tokens.pop();
  if (tokens.length === 0) return -1;

  if (!hasVanThi) {
    // Cặp hai từ trùng họ chỉ chặn ẩn ở nhãn yếu, hoặc nhãn mạnh có dưới 3 từ ("Họ tên Phạm Vi Giả" vẫn ẩn)
    if ((!isStrong || rawTokens.length < 3) && NON_NAME_PAIRS.has(`${firstPart} ${tokenParts(rawTokens[1]?.word ?? "")[0] ?? ""}`)) return -1;
    // Nhãn mạnh sau đúng một dấu "." hoặc ",": chỉ ẩn khi từ đầu là họ ("Đã hỏi họ tên. Panadol..." giữ nguyên)
    if (isStrong && singleDotOrComma && !VIET_SURNAMES.has(firstPart)) return -1;
    // Từ đầu "từ" chỉ ẩn khi theo sau là "Văn"/"Thị" và còn từ viết hoa ("BN TỪ THANH HÓA" giữ nguyên)
    if (firstPart === "từ") return -1;
  }
  if (isStrong) {
    if (tokens.length === 1) {
      if (SINGLE_LETTER_RE.test(tokens[0].word.replace(/\./g, ""))) return -1;
      const afterPos = skipSpaces(text, tokens[0].end);
      if (afterPos > tokens[0].end) {
        LOWER_START_RE.lastIndex = afterPos;
        if (LOWER_START_RE.test(text)) return -1;
      }
    }
  } else if (!hasVanThi) {
    if (tokens.length < 2) return -1;
    const isClear = CLEAR_SURNAMES.has(firstPart);
    if (usedDotOrComma) {
      if (!isClear) return -1;
    } else if (!isClear) {
      if (!AMBIGUOUS_SURNAMES.has(firstPart) || tokens.length < 3 || !MIDDLE_NAMES.has(tokens[1].word.toLowerCase())) return -1;
    }
  }
  const last = tokens[tokens.length - 1];
  return SINGLE_INITIAL_DOT_RE.test(last.word) ? last.end - 1 : last.end;
}

function locateMaskedSpan(text, sep, isStrong, isRelative) {
  const hon = readHonorific(text, sep.pos, isRelative);
  if (hon && (!isStrong || hon.isLower || hon.hasPunctAfter)) {
    const endAfter = findNameEnd(text, hon.nextPos, {
      isStrong, usedDotOrComma: sep.hasDotOrComma || hon.hasDotOrComma, singleDotOrComma: sep.singleDotOrComma || hon.singleDotOrComma,
    });
    if (endAfter >= 0) return { start: hon.nextPos, end: endAfter };
  }
  const endDirect = findNameEnd(text, sep.pos, { isStrong, usedDotOrComma: sep.hasDotOrComma, singleDotOrComma: sep.singleDotOrComma });
  return endDirect >= 0 ? { start: sep.pos, end: endDirect } : null;
}

// Hàm thuần: chỉ thay phần tên người sau nhãn bằng [đã ẩn], giữ nguyên mọi chữ còn lại trên dòng
export function maskLabeledNames(line) {
  if (typeof line !== "string" || !line) return "";
  const text = line.normalize("NFC");
  LABEL_RE.lastIndex = 0;
  let out = "";
  let lastCopied = 0;
  let changed = false;
  let match;
  while ((match = LABEL_RE.exec(text)) !== null) {
    const sep = consumeSeparator(text, match.index + match[0].length);
    if (!sep || sep.pos >= text.length) continue;
    const span = locateMaskedSpan(text, sep, Boolean(match[1]), Boolean(match[3]));
    if (!span) continue;
    out += `${text.slice(lastCopied, span.start)}${MASKED_NAME_TOKEN}`;
    lastCopied = span.end;
    changed = true;
    LABEL_RE.lastIndex = span.end;
  }
  return changed ? out + text.slice(lastCopied) : line;
}
