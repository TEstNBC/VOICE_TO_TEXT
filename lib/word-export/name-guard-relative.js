// Hỗ trợ tách dấu ngăn, từ xưng hô/quan hệ (1 và 2 chữ) và tên người nhà thứ hai trên cùng dòng cho name-guard.js.
// Tách riêng để giữ mỗi tệp dưới 200 dòng và không tạo phụ thuộc vòng.

import {
  HONORIFIC_WORDS, HSPACE_CHARS, KINSHIP_WORDS, LA_CONNECTOR_RE, OPEN_WRAP_CHARS,
  PLAIN_WORD_RE, SEP_PUNCT_CHARS, TWO_WORD_KINSHIPS, VA_CONNECTOR_RE,
} from "./name-guard-words.js";

export function skipSpaces(text, pos) {
  let i = pos;
  while (i < text.length && HSPACE_CHARS.has(text[i])) i += 1;
  return i;
}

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
export function consumeSeparator(text, start) {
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

// Cho phép một từ xưng hô, hoặc từ quan hệ 1–2 chữ sau nhãn người nhà ("con trai", "anh trai", "mẹ chồng"...) chen trước tên
export function readHonorific(text, pos, allowKinship = false) {
  PLAIN_WORD_RE.lastIndex = pos;
  const m = PLAIN_WORD_RE.exec(text);
  if (!m) return null;
  const [word, lower] = [m[0], m[0].toLowerCase()];
  let next = m.index + word.length;
  let isLower = word === lower;
  if (allowKinship && KINSHIP_WORDS.has(lower)) {
    const sp = skipSpaces(text, next);
    PLAIN_WORD_RE.lastIndex = sp;
    const m2 = sp > next ? PLAIN_WORD_RE.exec(text) : null;
    if (m2 && TWO_WORD_KINSHIPS.has(`${lower} ${m2[0].toLowerCase()}`)) {
      next = m2.index + m2[0].length;
      isLower = isLower && m2[0] === m2[0].toLowerCase();
    }
  } else if (!HONORIFIC_WORDS.has(lower)) return null;
  const hasClosingParen = next < text.length && text[next] === ")";
  if (hasClosingParen) next += 1;
  const hasPunctAfter = hasClosingParen || (next < text.length && (SEP_PUNCT_CHARS.has(text[next]) || OPEN_WRAP_CHARS.has(text[next])));
  const sep = consumeSeparator(text, next);
  if (!sep || sep.pos >= text.length) return null;
  return { nextPos: sep.pos, isLower, hasPunctAfter, hasDotOrComma: sep.hasDotOrComma, singleDotOrComma: sep.singleDotOrComma };
}

// Đọc phần nối ngay sau tên người nhà vừa ẩn: ",", ";", "và" hoặc "(" (có thể kèm ", và" hay ", (")
function consumeRelativeFollowup(text, start) {
  let pos = skipSpaces(text, start);
  if (pos >= text.length) return null;
  let openedParen = false;
  const ch = text[pos];
  if (ch === "," || ch === ";") {
    pos = skipSpaces(text, pos + 1);
    VA_CONNECTOR_RE.lastIndex = pos;
    const va = VA_CONNECTOR_RE.exec(text);
    if (va) {
      const afterVa = va.index + va[0].length;
      const sp = skipSpaces(text, afterVa);
      if (sp > afterVa || text[afterVa] === "(") pos = sp;
    }
    if (text[pos] === "(") {
      openedParen = true;
      pos = skipSpaces(text, pos + 1);
    }
    return pos < text.length ? { pos, openedParen } : null;
  }
  if (ch === "(") {
    pos = skipSpaces(text, pos + 1);
    return pos < text.length ? { pos, openedParen: true } : null;
  }
  if (pos > start) {
    VA_CONNECTOR_RE.lastIndex = pos;
    const va = VA_CONNECTOR_RE.exec(text);
    if (va) {
      const afterVa = va.index + va[0].length;
      const sp = skipSpaces(text, afterVa);
      if (sp > afterVa || text[afterVa] === "(") {
        pos = sp;
        if (text[pos] === "(") {
          openedParen = true;
          pos = skipSpaces(text, pos + 1);
        }
        return pos < text.length ? { pos, openedParen } : null;
      }
    }
  }
  return null;
}

// Sau khi đã ẩn tên đầu đứng sau nhãn người nhà, ẩn tiếp tên thứ hai trở đi sau "và", ",", ";", "(" theo đúng luật nhãn yếu
export function collectRelativeFollowups(text, firstEnd, locateSpan) {
  const spans = [];
  let scanPos = firstEnd;
  while (scanPos < text.length) {
    const conn = consumeRelativeFollowup(text, scanPos);
    if (!conn) break;
    const span = locateSpan(text, { pos: conn.pos, hasDotOrComma: false, singleDotOrComma: false }, false, true);
    if (!span) break;
    spans.push(span);
    scanPos = span.end;
    if (conn.openedParen && text[scanPos] === ")") scanPos += 1;
  }
  return spans;
}
