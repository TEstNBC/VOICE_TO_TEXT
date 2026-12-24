// Tách và ghép lại MỘT dòng số đo của nháp:
//   4d: "  Trán (36,50–36,90°C): 36,7°C | trong chuẩn (ghi chú)"
//   4e: "  Phổi (Tay >3,5–<9): PI(T): 4,2 | PI(P): 5,1 | PR(T): 80 | PR(P): 82 | Sóng: đều"

import { PI_FIELDS } from "./measure-cell-map.js";
import { claimedRows, NO_DATA, parseRow } from "./measure-rows.js";

const PI_LABELS = ["PI(T)", "PI(P)", "PR(T)", "PR(P)", "Sóng"];
const LABEL_RE = /^(?:(?:(PI|PR)\s*[.(]?\s*)?([TP])\)?<?|(Sóng|wave))\s*[:=]\s*/i;
const SOURCE_RE = /\[Nguồn:[^\]]*\]/gi;
const RANGE_MARK_RE = /\[ngoài chuẩn[^\]]*\]/gi;
const TEMP_FLAG_RE = /^(?:trong chuẩn|ngoài chuẩn(?:\s*\([<>]\s*(?:min|max)\))?)\s*/i;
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

// Dòng thật sự là hàng rowKey: nhãn đầu dòng chỉ đúng hàng đó và phần số không kéo theo hàng khác.
// Trả về các phần để sửa, hoặc null nếu là câu bác sĩ gõ tự do (không được đè lên)
export function readRowLine(blockKey, rowKey, line) {
  const { prefix, values } = splitLine(line);
  const owners = claimedRows(blockKey, prefix);
  if (values.length === 0 || owners.size !== 1 || !owners.has(rowKey)) return null;
  const numbers = values.slice(0, blockKey === "sec4d" ? 1 : 4);
  if (numbers.some((value) => claimedRows(blockKey, value).size > 0)) return null;
  if (blockKey === "sec4d") return { prefix, value: values[0], rest: values.slice(1) };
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

export function writeTempLine(row, parts, value) {
  const [first = "", ...others] = parts.rest;
  const note = first.replace(TEMP_FLAG_RE, "").trim();
  const num = toNumber(value);
  const flag = num === null ? "" : num < row.min ? "ngoài chuẩn (< min)" : num > row.max ? "ngoài chuẩn (> max)" : "trong chuẩn";
  const sources = value ? (parts.value.match(SOURCE_RE) ?? []) : [];
  const shown = [value ? `${value}${num === null ? "" : "°C"}` : NO_DATA, ...sources].join(" ");
  return `${parts.prefix}: ${[shown, [flag, note].filter(Boolean).join(" "), ...others].filter(Boolean).join(" | ")}`;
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
