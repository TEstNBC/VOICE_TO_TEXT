// Đọc và ghi đúng một ô số đo (nhiệt lưu 4d, PI 4e) của tờ Word vào nháp.
// Ghi chú, nhãn nguồn, dòng tham chiếu và chữ bác sĩ gõ tự do trong cùng mục đều được giữ nguyên.

import { replaceEditableBlockInDraft } from "../merge/viet-y-editor-sync.js";
import { TEMP_REFERENCE_RE } from "../word-export/viet-y-draft-parser-helpers.js";
import { hasTempZoneLabel, splitMergedTempLine } from "../word-export/viet-y-temp-rows.js";
import { PI_FIELDS } from "./measure-cell-map.js";
import { bareValue, cleanTypedValue, readRowLine, splitTempValue, writePiLine, writeTempLine } from "./measure-line.js";
import { blankLine, claimedRows, isNoPiLine, NO_PI_LINE, parseRow, readBlockLines, rowsOf } from "./measure-rows.js";

const isTemp = (cell) => cell.blockKey === "sec4d";

// Vị trí dòng Word đang đọc (picked) và dòng đúng nhãn của hàng (own) trong ô nháp
function locateRow(items, blockKey, rowKey) {
  return {
    picked: items.findIndex(({ claims }) => claims.has(rowKey)),
    own: items.findIndex(({ line, claims }) => claims.has(rowKey) && readRowLine(blockKey, rowKey, line)),
  };
}

function readValue(items, { blockKey, rowKey, field }) {
  const { picked, own } = locateRow(items, blockKey, rowKey);
  if (picked < 0) return "";
  const { line } = items[picked];
  const raw = picked !== own
    ? parseRow(blockKey, rowKey, line)[field === "temp" ? "tempRaw" : field]
    : field === "temp"
      ? readRowLine(blockKey, rowKey, line).value
      : readRowLine(blockKey, rowKey, line).slots[PI_FIELDS.indexOf(field)];
  // Ô nhiệt 4d chỉ hiện ý đầu; mục 4e giữ nguyên
  return field === "temp" ? splitTempValue(raw).head : bareValue(raw);
}

// Trả về chữ trong ô, không kèm "°C"; "" nếu ô trống hoặc nháp chưa có mục này
export function readMeasureCell(draft, cell) {
  const items = cell ? readBlockLines(draft, cell.blockKey) : null;
  return items ? readValue(items, cell) : "";
}

// Bộ đọc Word cắt "4,2;" thành "4" khi câu không có dấu "|": lấy lại đủ số ngay sau nhãn của đúng cột đó,
// để không ghi số bị cắt vào nháp. Không khớp thì giữ nguyên số Word đọc, không đoán từ cột khác.
// Phần thập phân để tùy chọn: phải dừng ở nhãn đầu tiên như Word, không nhảy sang nhãn của kinh khác hay lần đo lại
const COLUMN_LABELS = { piLeft: "PI\\s*[.(]?\\s*T", piRight: "PI\\s*[.(]?\\s*P", prLeft: "PR\\s*[.(]?\\s*T", prRight: "PR\\s*[.(]?\\s*P" };
function fullNumber(value, field, line) {
  if (!COLUMN_LABELS[field] || line.includes("|") || !/^\d+$/.test(value)) return value;
  const full = line.match(new RegExp(`${COLUMN_LABELS[field]}\\)?<?\\s*[:=]\\s*(\\d+(?:[.,]\\d+)?(?:\\s*\\?)?)`, "i"))?.[1];
  return full?.split(/[.,]/)[0] === value ? full : value;
}

const hasContent = (parts) => (parts.slots ?? [parts.value]).some((slot) => bareValue(slot)) || parts.rest.some(Boolean);

// Hàng chưa có dòng riêng: dựng phần đầu theo mẫu; số PI Word đang đọc từ câu tự do thì mang theo để ô khác không mất
function newParts(items, picked, row, { blockKey }) {
  if (blockKey === "sec4d") return { prefix: row.prefix, value: "", rest: [] };
  const parsed = picked >= 0 ? parseRow(blockKey, row.key, items[picked].line) : {};
  const slots = PI_FIELDS.map((field, i) => {
    const value = fullNumber(bareValue(parsed[field]), field, items[picked]?.line ?? "");
    const own = claimedRows(blockKey, value).size > 0 ? cleanTypedValue(value.split(/;|,\s/)[0], field) : value;
    return own && `${["PI(T)", "PI(P)", "PR(T)", "PR(P)", "Sóng"][i]}: ${own}`;
  });
  return { prefix: row.prefix, slots, rest: [] };
}

// Chỗ chèn dòng mới: trước dòng đã nhắc nhãn của đúng vùng (T126g) và trước hàng kế tiếp trong bảng, không có thì cuối ô
function insertIndex(lines, blockKey, rowKey) {
  const rows = rowsOf(blockKey);
  const later = rows.slice(rows.findIndex((row) => row.key === rowKey) + 1);
  const next = lines.findIndex((line) => later.some((row) => readRowLine(blockKey, row.key, line)));
  const mention = blockKey === "sec4d"
    ? lines.findIndex((line) => !TEMP_REFERENCE_RE.test(line.trim()) && hasTempZoneLabel(line, rowKey))
    : -1;
  if (mention >= 0 && (next < 0 || mention < next)) return mention;
  if (next >= 0) return next;
  let end = lines.length;
  while (end > 0 && !lines[end - 1].trim()) end -= 1;
  return end;
}

// Chữ trong dòng vừa ghi có thể trùng tên hàng khác (ví dụ Sóng: "xem lại mật"): đưa dòng của hàng kia lên trước để Word không đọc nhầm
function protectOtherRows(lines, newLine, blockKey, rowKey) {
  const out = [...lines];
  for (const row of rowsOf(blockKey)) {
    if (row.key === rowKey || !claimedRows(blockKey, newLine).has(row.key)) continue;
    const at = out.indexOf(newLine);
    const own = out.findIndex((line) => readRowLine(blockKey, row.key, line));
    if (own >= 0 && own < at) continue;
    const [line] = own >= 0 ? out.splice(own, 1) : [blankLine(row)];
    out.splice(at, 0, line);
  }
  return out;
}

// Ghi một ô và trả về nháp mới; nháp trống hoặc không có tiêu đề mục 4(d)/4(e) thì trả nguyên văn
export function writeMeasureCell(draft, cell, value) {
  const text = String(draft ?? "");
  const items = cell ? readBlockLines(text, cell.blockKey) : null;
  if (!items) return text;
  const { blockKey, rowKey, field } = cell;
  const typed = cleanTypedValue(value, field);
  if (typed === readValue(items, cell)) return text;

  const rows = rowsOf(blockKey);
  const row = rows.find((item) => item.key === rowKey);
  const located = locateRow(items, blockKey, rowKey);
  const { picked } = located;
  // Dòng nhiệt gộp nhiều vùng tách được: tách thành mỗi vùng một dòng trước khi ghi để giữ nguyên số và ghi chú các vùng kia (T126f)
  if (isTemp(cell) && picked >= 0 && items[picked].claims.size > 1) {
    const expanded = splitMergedTempLine(items[picked].line);
    if (expanded && expanded.every((part) => claimedRows("sec4d", part).size < items[picked].claims.size)) {
      const splitLines = items.map((item) => item.line);
      splitLines.splice(picked, 1, ...expanded);
      return writeMeasureCell(replaceEditableBlockInDraft(text, blockKey, splitLines.join("\n")), cell, value);
    }
  }
  // Dòng của hàng này có số nhưng đang bị một câu đứng trước che: giữ nguyên dòng đó, ghi thành dòng mới
  const isCovered = located.own >= 0 && located.own !== picked && hasContent(readRowLine(blockKey, rowKey, items[located.own].line));
  const own = isCovered ? -1 : located.own;
  const parts = own >= 0 ? readRowLine(blockKey, rowKey, items[own].line) : newParts(items, picked, row, cell);
  const hasLaterClaim = items.some((item, idx) => idx > own && item.claims.has(rowKey));
  const emptyToken = (own < 0 && picked >= 0) || hasLaterClaim ? "[trống]" : undefined;
  const newLine = isTemp(cell) ? writeTempLine(row, parts, typed, { emptyToken }) : writePiLine(row, parts, field, typed);

  let lines = items.map((item) => item.line);
  const noTable = isTemp(cell) ? -1 : lines.findIndex(isNoPiLine);
  if (own >= 0 && own === picked) {
    lines[own] = newLine;
  } else if (picked >= 0) {
    // Một câu tự do đứng trước đang bị Word đọc nhầm thành hàng này: dòng số đo phải đứng trước câu đó
    if (own >= 0) lines.splice(own, 1);
    lines.splice(picked, 0, newLine);
  } else if (noTable >= 0) {
    // Có số đầu tiên thì thay câu "Chưa ghi nhận bảng PI" bằng các hàng còn thiếu, như khi ghép tự động.
    // Hàng Word đang đọc từ câu bác sĩ gõ thì không chèn dòng trống, vì dòng trống sẽ che mất số
    const missing = rows.filter((item) => item.key === rowKey || locateRow(items, blockKey, item.key).picked < 0);
    lines.splice(noTable, 1, ...missing.map((item) => (item.key === rowKey ? newLine : blankLine(item))));
  } else {
    lines.splice(insertIndex(lines, blockKey, rowKey), 0, newLine);
  }
  lines = protectOtherRows(lines, newLine, blockKey, rowKey);

  // Xóa hết số thì trả về đúng câu ban đầu, để ô được coi lại là chưa sửa
  const blanks = isTemp(cell) ? [] : rows.map(blankLine);
  const start = lines.indexOf(blanks[0]);
  if (blanks.length > 0 && start >= 0 && blanks.every((line, i) => lines[start + i] === line)) {
    lines.splice(start, blanks.length, NO_PI_LINE);
  }
  return replaceEditableBlockInDraft(text, blockKey, lines.join("\n"));
}
