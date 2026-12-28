// Đọc 5 cột [PI trái, PI phải, PR trái, PR phải, Sóng] từ một đoạn kinh đã tách của Bảng PI.
// Hỗ trợ cả định dạng có dấu '|' lẫn không có '|', giữ nguyên phần thập phân và dấu '?'.

const EMPTY_CELL = "[trống]";
const PI_COLUMN_COUNT = 5;

// Mảnh regex dùng chung cho nhãn bên (Trái/Phải) và cụm ngoặc mở đầu như "(N.cái)"
export const SIDE_TOKEN = "(?:T|P|Trái|Phải)";
export const LEADING_PARENS_RE = /^(?:\s*\([^)]*\))+/;
const LEADING_COLON_RE = /^\s*[:=]\s*/;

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
