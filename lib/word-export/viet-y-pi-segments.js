// Tách các dòng Bảng PI thành đoạn riêng theo 8 kinh và xuất lại hàm đọc 5 cột từ viet-y-pi-columns.js.
// Giữ nguyên phần thập phân (',' hoặc '.') và dấu '?', không để số của kinh sau tràn sang kinh trước.

import { LEADING_PARENS_RE, SIDE_TOKEN } from "./viet-y-pi-columns.js";
export { parsePiSegmentColumns } from "./viet-y-pi-columns.js";

// Mảnh regex cho nhãn Sóng
const WAVE_TOKEN = "(?:S[oó]ng(?:\\s+không\\s+đều)?|wave)";

// Bỏ thẻ nguồn và dấu phân cách thừa ở cuối đoạn kinh
const SOURCE_TAG_RE = /\[Nguồn:[^\]]+\]/gi;
const TRAILING_MID_SEPARATOR_RE = /(?:[\s;,|/•]+|\s+[-–—]\s*)+$/;
const TRAILING_END_SEPARATOR_RE = /[\s;]+$/;

// Ngữ cảnh trước/sau tên kinh để lọc nhãn kinh thật, tránh khớp nhầm chữ trùng trong câu ghi chú
const LINE_START_PREFIX_RE = /^(?:[-*•\d.)\s]*|(?:[-*•\s]*PI\s+))$/i;
const AFTER_SEMICOLON_PREFIX_RE = /;\s*(?:[-*•\s]*|PI\s+)?$/i;
const AFTER_SEMICOLON_FALLBACK_RE = /^\s*(?:\||$|;)/;
const INLINE_SEPARATOR_PREFIX_RE = /(?:\||[,/–—•]|\s-|\s)\s*(?:PI\s+)?$/i;
const AFTER_MERIDIAN_BRANCHES = [
  "[:=]",
  `(?:PI|PR)\\s*[.(]?\\s*${SIDE_TOKEN}\\)?<?\\s*[:=]`,
  `${SIDE_TOKEN}\\s*[:=]`,
  `${WAVE_TOKEN}\\s*[:=]`,
];
const AFTER_MERIDIAN_RE = new RegExp(`^\\s*(?:${AFTER_MERIDIAN_BRANCHES.join("|")})`, "i");

// Quét mọi vị trí khớp tên kinh trên dòng; xếp theo vị trí bắt đầu, cùng vị trí ưu tiên tên dài hơn
function findRawMeridianHits(cleanLine, piMatchers) {
  const hits = [];
  for (const [key, matcher] of Object.entries(piMatchers)) {
    const globalMatcher = new RegExp(matcher.source, "giu");
    for (const match of cleanLine.matchAll(globalMatcher)) {
      hits.push({ key, start: match.index, end: match.index + match[0].length });
    }
  }
  hits.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  return hits;
}

// Khử khớp chồng lấn: vì đã ưu tiên tên dài hơn, "Tâm bào" sẽ giữ nguyên và không bị tách nhầm thành "Tâm"
function removeOverlappingHits(sortedHits) {
  const result = [];
  for (const hit of sortedHits) {
    const previous = result[result.length - 1];
    if (!previous || hit.start >= previous.end) result.push(hit);
  }
  return result;
}

// Lọc nhãn kinh thật sự: tên kinh (như "thận", "mật", "tâm") có thể xuất hiện trong ghi chú chứ không phải mục PI.
// Chỉ nhận khi đứng đầu dòng, sau ';' kèm dấu phân cách/trường số đo, hoặc sau dấu ngăn cách có trường số đo theo sau.
function isMeridianHeadingHit(cleanLine, hit) {
  const before = cleanLine.slice(0, hit.start);
  const after = cleanLine.slice(hit.end).replace(LEADING_PARENS_RE, "");
  if (LINE_START_PREFIX_RE.test(before)) return true;
  const hasFieldAfter = AFTER_MERIDIAN_RE.test(after);
  if (AFTER_SEMICOLON_PREFIX_RE.test(before)) return hasFieldAfter || AFTER_SEMICOLON_FALLBACK_RE.test(after);
  return INLINE_SEPARATOR_PREFIX_RE.test(before) && hasFieldAfter;
}

// Tách mục 4e thành Map<key, { headerLen, text }> cho từng kinh.
// Vì sao dừng ở nhãn đầu: giữ lần xuất hiện đầu tiên của mỗi kinh (không để dòng lặp/ghi chú sau ghi đè)
// và cắt đoạn dừng ngay trước nhãn kinh kế tiếp để số đo kinh sau không tràn sang kinh đứng trước.
export function extractPiSegmentsByMeridian(sec4eLines, piMatchers) {
  const segmentsByKey = new Map();
  for (const line of sec4eLines) {
    const cleanLine = line.replace(SOURCE_TAG_RE, "").trim();
    const rawHits = findRawMeridianHits(cleanLine, piMatchers);
    const nonOverlappingHits = removeOverlappingHits(rawHits);
    const headingHits = nonOverlappingHits.filter((hit) => isMeridianHeadingHit(cleanLine, hit));
    for (let i = 0; i < headingHits.length; i += 1) {
      const hit = headingHits[i];
      if (segmentsByKey.has(hit.key)) continue;
      const hasNextHit = i + 1 < headingHits.length;
      const sliceEnd = hasNextHit ? headingHits[i + 1].start : cleanLine.length;
      const rawSegment = cleanLine.slice(hit.start, sliceEnd);
      const trailingRe = hasNextHit ? TRAILING_MID_SEPARATOR_RE : TRAILING_END_SEPARATOR_RE;
      const text = rawSegment.replace(trailingRe, "").trim();
      segmentsByKey.set(hit.key, { headerLen: hit.end - hit.start, text });
    }
  }
  return segmentsByKey;
}
