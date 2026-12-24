// Tách các dòng Bảng PI thành đoạn riêng theo 8 kinh và đọc 5 cột (PI trái, PI phải, PR trái, PR phải, Sóng).
// Giữ nguyên phần thập phân (',' hoặc '.') và dấu '?', không để số của kinh sau tràn sang kinh trước.

const EMPTY_CELL = "[trống]";
const PI_COLUMN_COUNT = 5;

// Mảnh regex dùng chung cho nhãn bên (Trái/Phải) và nhãn Sóng
const SIDE_TOKEN = "(?:T|P|Trái|Phải)";
const WAVE_TOKEN = "(?:S[oó]ng(?:\\s+không\\s+đều)?|wave)";

// Bỏ thẻ nguồn, cụm ngoặc mở đầu như "(N.cái)" và dấu phân cách thừa ở đầu/cuối đoạn kinh
const SOURCE_TAG_RE = /\[Nguồn:[^\]]+\]/gi;
const LEADING_PARENS_RE = /^(?:\s*\([^)]*\))+/;
const LEADING_COLON_RE = /^\s*[:=]\s*/;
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

// Nhãn đầu ô khi dòng có dấu '|', xếp theo đúng thứ tự 5 cột [PI(T), PI(P), PR(T), PR(P), Sóng]
const COLUMN_LABEL_PATTERNS = [
  /^(?:PI\s*[.(]?\s*)?(?:T|Trái)\)?<?\s*[:=]\s*/i,
  /^(?:PI\s*[.(]?\s*)?(?:P|Phải)\)?<?\s*[:=]\s*/i,
  /^PR\s*[.(]?\s*(?:T|Trái)\)?<?\s*[:=]\s*/i,
  /^PR\s*[.(]?\s*(?:P|Phải)\)?<?\s*[:=]\s*/i,
  /^(?:S[oó]ng(?:\s+không\s+đều)?|wave)\s*[:=]\s*/i,
];

// Mẫu đọc giá trị khi không có '|': nhận [...], (...) hoặc giá trị thường có thập phân/dấu '?';
// chặn trước nhãn cột kế tiếp (PI/PR/Sóng) để ô trống không nuốt nhầm nhãn đứng sau.
const NOT_NEXT_FIELD_LABEL = `(?!${[
  `PI\\s*[.(]?\\s*${SIDE_TOKEN}(?!\\p{L})`,
  `PR\\s*[.(]?\\s*${SIDE_TOKEN}(?!\\p{L})`,
  "(?:S[oó]ng|wave)\\s*[:=]",
].join("|")})`;
const PLAIN_VALUE_TOKEN = "(?:[^\\s;|/,?.]+(?:[.,]\\d+)*|\\?)(?:\\s*\\?)?";
const VALUE_PATTERN = `(?:\\[[^\\]\\n]+\\]|\\([^)\\n]+\\)|${NOT_NEXT_FIELD_LABEL}${PLAIN_VALUE_TOKEN})`;

function buildFieldValueRegex(labelPattern) {
  return new RegExp(`${labelPattern}\\s*[:=]\\s*(${VALUE_PATTERN})`, "iu");
}

// Danh sách regex đọc từng cột khi không có '|': ưu tiên nhãn đầy đủ (như PI(T):) trước nhãn ngắn (T:)
const NO_PIPE_COLUMN_PATTERNS = [
  [
    buildFieldValueRegex("PI\\s*[.(]?\\s*(?:T|Trái)\\)?<?"),
    buildFieldValueRegex("(?<!PR\\s*[.(]?\\s*)(?<![\\p{L}.(])(?:T|Trái)\\)?<?"),
  ],
  [
    buildFieldValueRegex("PI\\s*[.(]?\\s*(?:P|Phải)\\)?<?"),
    buildFieldValueRegex("(?<!PR\\s*[.(]?\\s*)(?<![\\p{L}.(])(?:P|Phải)\\)?<?"),
  ],
  [buildFieldValueRegex("PR\\s*[.(]?\\s*(?:T|Trái)\\)?<?")],
  [buildFieldValueRegex("PR\\s*[.(]?\\s*(?:P|Phải)\\)?<?")],
  [/(?:S[oó]ng(?:\s+không\s+đều)?|wave)\s*[:=]\s*([^|;\n]+)/i],
];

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

// Bỏ tên kinh, ngoặc giải thích như "(N.cái)" và dấu ':' / '=' mở đầu trước khi đọc số trong đoạn
function stripSegmentHeader(rawText, headerLen) {
  return rawText.slice(headerLen).replace(LEADING_PARENS_RE, "").replace(LEADING_COLON_RE, "").trim();
}

// Lấy phần giá trị nằm chung với tên kinh trước dấu '|' đầu tiên (nếu có)
function extractFirstPipedCell(firstPart, headerLen) {
  const tail = stripSegmentHeader(firstPart, headerLen);
  if (!tail) return "";
  if (COLUMN_LABEL_PATTERNS.some((re) => re.test(tail))) return tail;
  if (firstPart.includes(":")) return firstPart.split(":").slice(1).join(":").trim();
  return "";
}

// Đọc 5 cột từ đoạn có '|': điền các ô có nhãn vào đúng cột trước, ô không nhãn xếp vào cột trống theo thứ tự
function parsePipedSegment(segment, normalizeCellText) {
  const columns = Array(PI_COLUMN_COUNT).fill(EMPTY_CELL);
  const usedSlots = Array(PI_COLUMN_COUNT).fill(false);
  const unlabeledCells = [];
  const parts = segment.text.split("|").map((part) => part.trim());
  const firstCell = extractFirstPipedCell(parts[0], segment.headerLen);
  const cells = firstCell ? [firstCell, ...parts.slice(1)] : parts.slice(1);
  for (const cell of cells) {
    const colIndex = COLUMN_LABEL_PATTERNS.findIndex((re) => re.test(cell));
    if (colIndex >= 0) {
      columns[colIndex] = normalizeCellText(cell.replace(COLUMN_LABEL_PATTERNS[colIndex], ""));
      usedSlots[colIndex] = true;
    } else {
      unlabeledCells.push(cell);
    }
  }
  for (const cell of unlabeledCells) {
    const nextEmptySlot = usedSlots.indexOf(false);
    if (nextEmptySlot < 0) break;
    columns[nextEmptySlot] = normalizeCellText(cell);
    usedSlots[nextEmptySlot] = true;
  }
  return columns;
}

// Đọc 5 cột từ đoạn không có '|': thử từng mẫu theo thứ tự ưu tiên và dừng ở mẫu khớp đầu tiên
function parseUnpipedSegment(segment, normalizeCellText) {
  const columns = Array(PI_COLUMN_COUNT).fill(EMPTY_CELL);
  const body = stripSegmentHeader(segment.text, segment.headerLen);
  for (let colIndex = 0; colIndex < NO_PIPE_COLUMN_PATTERNS.length; colIndex += 1) {
    for (const pattern of NO_PIPE_COLUMN_PATTERNS[colIndex]) {
      const match = body.match(pattern);
      if (match) {
        columns[colIndex] = normalizeCellText(match[1]);
        break;
      }
    }
  }
  return columns;
}

// Đọc đủ 5 giá trị cột [piLeft, piRight, prLeft, prRight, wave] cho một đoạn kinh
export function parsePiSegmentColumns(segment, normalizeCellText) {
  if (!segment) return Array(PI_COLUMN_COUNT).fill(EMPTY_CELL);
  if (segment.text.includes("|")) return parsePipedSegment(segment, normalizeCellText);
  return parseUnpipedSegment(segment, normalizeCellText);
}
