// Tách và ghép lại MỘT dòng số đo của nháp:
//   4d: "  Trán (36,50–36,90°C): 36,7°C | trong chuẩn (ghi chú)"
//   4e: "  Phổi (Tay >3,5–<9): PI(T): 4,2 | PI(P): 5,1 | PR(T): 80 | PR(P): 82 | Sóng: đều"

import { PI_FIELDS } from "./measure-cell-map.js";
import { claimedRows, NO_DATA, parseRow } from "./measure-rows.js";

const PI_LABELS = ["PI(T)", "PI(P)", "PR(T)", "PR(P)", "Sóng"];
const LABEL_RE = /^(?:(?:(PI|PR)\s*[.(]?\s*)?([TP])\)?<?|(Sóng|wave))\s*[:=]\s*/i;
const SOURCE_RE = /\[Nguồn:[^\]]*\]/gi;
const RANGE_MARK_RE = /\[ngoài chuẩn[^\]]*\]/gi;
const TEMP_FLAG_RE = /^(?:trong chuẩn|ngoài chuẩn(?:\s*\([<>]\s*(?:min|max)\))?)\s*(?:[;,]\s*)?/i;
// Ý đầu của giá trị nhiệt: ngoặc vuông, khoảng nhiệt độ (số sau là 3x hoặc 40–43), số phẩy cách một chữ số lẻ (36, 7),
// hoặc số thường; kèm tối đa 2 hậu tố đơn vị/hỏi chấm (°C, ?, hoặc độ/độ C khi kết thúc/tới dấu tách)
const LEADING_TEMP_RE = /^(?:\[[^\]\n]+\]|\d+(?:[.,]\d+)?\s*[-–]\s*(?:3\d|4[0-3])(?:[.,]\d+)?(?=$|\s|\(|;|,\s|°|\?)|\d+,\s+\d(?=$|;|,\s|\?|\s*(?:\(|°))|\d+(?:[.,]\d+)?)(?:\s*°\s*C|\s*\?|\s*độ(?:\s*C)?(?=$|\s*\(|;|,\s)){0,2}/iu;
const TEMP_UNIT_TAIL_RE = /\s*độ(?:\s*C)?$/iu;
const AFTER_LEADING_TEMP_RE = /^(?:\s+|(?=\()|;|,\s)/;
// Tên vùng nhiệt đi liền một số nhiệt 3x/4x (ví dụ "Trán: 36,7 Lòng bàn tay 36,2") để không ghi đè dòng gộp;
// loại tay trái (trái, T, (T), (trái)) vì bảng chỉ có Lòng bàn tay phải
const OTHER_TEMP_ZONE_NUM_RES = {
  head: /(?<!\p{L})(?:trán|đầu)(?:\s+(?:phải|trái))?(?!\p{L})\s*[:=]?\s*(?:3\d|4\d)(?:[.,]\d+)?(?!\d)/iu,
  palm: /(?<!\p{L})(?:(?:lòng\s+)?bàn\s+)?tay(?!\p{L})(?!\s+(?:trái|t)(?!\p{L})|\s*\(\s*(?:trái|t)\s*\))(?:\s+(?:phải|p)(?!\p{L})|\s*\(\s*(?:phải|p)\s*\))?\s*[:=]?\s*(?:3\d|4\d)(?:[.,]\d+)?(?!\d)/iu,
  sole: /(?<!\p{L})(?:(?:lòng\s+)?bàn\s+)?chân(?:\s+(?:phải|trái))?(?!\p{L})\s*[:=]?\s*(?:3\d|4\d)(?:[.,]\d+)?(?!\d)/iu,
};
const BLANK_RE = /^(?:|[[(]?\s*trống\s*[\])]?|[—–-]+|\[chưa có[^\]]*\])$/i;
const NUMBER_RE = /^\d+(?:[.,]\d*)?$/;
const MAX_VALUE_LEN = 60;

const toNumber = (value) => (NUMBER_RE.test(value) ? Number(value.replace(",", ".")) : null);
const unblank = (value) => (BLANK_RE.test(value) ? "" : value);

// Giá trị trần của một ô: bỏ nhãn cột, nhãn nguồn, dấu ngoài chuẩn và °C
export function bareValue(text) {
  const plain = String(text ?? "").replace(SOURCE_RE, "").replace(RANGE_MARK_RE, "").trim();
  return unblank(plain.replace(LABEL_RE, "").replace(/\s*°\s*C$/i, "").trim());
}

// Làm sạch chữ bác sĩ gõ để không tạo thêm cột, thêm dòng hay nhãn giả. Vẫn cho gõ "[4,2?]" (số chưa chắc)
export function cleanTypedValue(value, field) {
  let text = String(value ?? "").replace(/[|\s]+/g, " ").trim();
  text = text.replace(SOURCE_RE, "").replace(RANGE_MARK_RE, "").trim().replace(LABEL_RE, "");
  if (field !== "wave") text = text.replace(/[:=]/g, " ");
  if (!/^\[[^[\]]*\]$/.test(text) || /^\[\s*(?:Nguồn|ngoài chuẩn)/i.test(text)) text = text.replace(/[[\]]/g, "");
  return bareValue(text.replace(/\s+/g, " ").trim().slice(0, MAX_VALUE_LEN));
}

// Tách "nhãn hàng" và các cột; cột đầu nằm sau dấu ":" nếu có, giống cách bộ đọc Word tách
function splitLine(line) {
  const parts = line.split("|");
  const cut = parts[0].search(parts.length > 1 ? /:/ : /[:=]/);
  if (cut < 0) return { prefix: parts[0].trimEnd(), values: parts.slice(1).map((s) => s.trim()) };
  const first = parts[0].slice(cut + 1).trim();
  return { prefix: parts[0].slice(0, cut).trimEnd(), values: [...(first || parts.length === 1 ? [first] : []), ...parts.slice(1).map((s) => s.trim())] };
}

// Kiểm tra phần giá trị nhiệt có nhắc tên vùng khác đi liền số nhiệt 3x/4x hay không
function hasOtherTempZoneNumber(rowKey, text) {
  return Object.entries(OTHER_TEMP_ZONE_NUM_RES).some(([key, re]) => key !== rowKey && re.test(text));
}

// Dòng thật sự là hàng rowKey: nhãn đầu dòng chỉ đúng hàng đó và phần số không kéo theo hàng khác.
// Trả về các phần để sửa, hoặc null nếu là câu bác sĩ gõ tự do (không được đè lên)
export function readRowLine(blockKey, rowKey, line) {
  if (blockKey === "sec4d" && claimedRows(blockKey, line).size > 1) return null;
  const { prefix, values } = splitLine(line);
  const owners = claimedRows(blockKey, prefix);
  if (values.length === 0 || owners.size !== 1 || !owners.has(rowKey)) return null;
  if (blockKey === "sec4d") {
    if (hasOtherTempZoneNumber(rowKey, values[0])) return null;
    return { prefix, value: values[0], rest: values.slice(1) };
  }
  if (values.slice(0, 4).some((value) => claimedRows(blockKey, value).size > 0)) return null;
  return line.includes("|") ? { prefix, ...toPiSlots(values) } : readPlainPiLine(rowKey, prefix, line, values[0]);
}

// Xếp các cột PI vào 5 ngăn theo nhãn; cột không nhãn thì theo thứ tự
function toPiSlots(values) {
  const slots = ["", "", "", "", ""];
  const rest = [];
  values.forEach((value, i) => {
    const [, kind, side, wave] = value.match(LABEL_RE) ?? [];
    const labeled = wave ? 4 : kind ? (/PI/i.test(kind) ? 0 : 2) + (/T/i.test(side) ? 0 : 1) : i;
    if (labeled < 5 && !slots[labeled]) slots[labeled] = value;
    else rest.push(value);
  });
  return { slots, rest };
}

// Dòng PI không có dấu "|": lấy số như Word đọc; còn thừa chữ khác thì coi là câu tự do để không làm mất chữ
function readPlainPiLine(rowKey, prefix, line, body) {
  if (!unblank(body)) return { prefix, slots: ["", "", "", "", ""], rest: [] };
  const row = parseRow("sec4e", rowKey, line);
  const slots = PI_FIELDS.map((field) => unblank(row[field]));
  const left = slots.filter(Boolean).reduce((text, value) => text.replace(value, ""), body);
  return /[\p{L}\p{N}]/u.test(left.replace(/P[IR]\s*[.(]?\s*[TP]\)?|Sóng|wave/gi, "")) ? null : { prefix, slots, rest: [] };
}

// Tách giá trị nhiệt thành ý đầu (hiển thị trong ô) và ý sau (giữ làm ghi chú); bỏ nhãn [Nguồn: ...] và [ngoài chuẩn ...]:
// - Mở đầu bằng số hoặc ngoặc vuông rồi tới khoảng trắng, "(", ";" hoặc ", ": giữ hết phần sau, bỏ dấu tách đầu.
// - Mở đầu bằng chữ: cắt tại ";" hoặc ", " đầu tiên ngoài ngoặc tròn.
export function splitTempValue(raw) {
  const clean = String(raw ?? "").replace(SOURCE_RE, "").replace(RANGE_MARK_RE, "").trim();
  const leading = clean.match(LEADING_TEMP_RE);
  if (leading) {
    const rest = clean.slice(leading[0].length);
    if (!rest || AFTER_LEADING_TEMP_RE.test(rest)) {
      const head = bareValue(leading[0].replace(TEMP_UNIT_TAIL_RE, ""));
      return { head, tail: rest ? rest.replace(/^\s*(?:;|,\s)?\s*/, "").trim() : "" };
    }
  }
  let depth = 0;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (ch === "(") depth += 1;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (depth === 0) {
      if (ch === ";") return { head: bareValue(clean.slice(0, i)), tail: clean.slice(i + 1).trim() };
      if (ch === "," && /\s/.test(clean[i + 1] ?? "")) {
        return { head: bareValue(clean.slice(0, i)), tail: clean.slice(i + 2).trim() };
      }
    }
  }
  return { head: bareValue(clean), tail: "" };
}

export function writeTempLine(row, parts, value, { emptyToken = NO_DATA } = {}) {
  const [first = "", ...others] = parts.rest;
  // Ý sau của dòng gốc luôn được giữ làm ghi chú; bỏ nếu bác sĩ vừa gõ lại đúng ý sau đó (không phân biệt hoa thường)
  const rawExtra = splitTempValue(parts.value).tail.replace(TEMP_FLAG_RE, "").trim();
  const typedTail = splitTempValue(value).tail;
  const extra = typedTail && rawExtra.toLowerCase() === typedTail.toLowerCase() ? "" : rawExtra;
  const note = [extra, first.replace(TEMP_FLAG_RE, "").trim()].filter(Boolean).join(" | ");
  const num = toNumber(value);
  const flag = num === null ? "" : num < row.min ? "ngoài chuẩn (< min)" : num > row.max ? "ngoài chuẩn (> max)" : "trong chuẩn";
  const sources = value ? (parts.value.match(SOURCE_RE) ?? []) : [];
  const tail = [[flag, note].filter(Boolean).join(" "), ...others].filter(Boolean);
  // Khi xoá ô có đẩy ý khác sang cột ghi chú hoặc chèn đè dòng tự do phía dưới, ghi "[trống]" để parseTempRows nhận isEmpty = true
  const shown = [value ? `${value}${num === null ? "" : "°C"}` : extra ? "[trống]" : emptyToken, ...sources].join(" ");
  return `${parts.prefix}: ${[shown, ...tail].join(" | ")}`;
}

export function writePiLine(row, parts, field, value) {
  const at = PI_FIELDS.indexOf(field);
  const slots = parts.slots.map((slot, i) => {
    if (i !== at) return bareValue(slot) ? slot : "";
    const num = i < 2 ? toNumber(value) : null;
    const mark = num === null ? "" : num <= row.min ? "[ngoài chuẩn < min]" : num >= row.max ? "[ngoài chuẩn > max]" : "";
    return value ? [`${PI_LABELS[i]}: ${value}`, mark, ...(slot.match(SOURCE_RE) ?? [])].filter(Boolean).join(" ") : "";
  });
  if (!slots.some(Boolean) && parts.rest.length === 0) return `${parts.prefix}: ${NO_DATA}`;
  // Word đọc theo thứ tự cột nên có Sóng thì phải ghi đủ hai cột PR phía trước
  const count = parts.rest.length > 0 || slots[4] ? 5 : slots[2] || slots[3] ? 4 : 2;
  return `${parts.prefix}: ${[...slots.slice(0, count).map((slot, i) => slot || `${PI_LABELS[i]}: (trống)`), ...parts.rest].join(" | ")}`;
}
