// Bộ hàm thuần chuẩn hóa đơn vị, tách khoảng tham chiếu và so sánh mức độ chỉ số xét nghiệm (cao/thấp/bình thường/không so được).
// Xuất normalizeUnit, parseReferenceRange và classifyLabValue; tuyệt đối không tự quy đổi hệ đơn vị và không bao giờ throw.

import { parseLabNumber } from "./number-parser.js";

const UPPER_BOUND_PATTERN = /^(<=|<|≤)\s*(\d[\d.,]*)\s*(.*)$/;
const LOWER_BOUND_PATTERN = /^(>=|>|≥)\s*(\d[\d.,]*)\s*(.*)$/;
const RANGE_PATTERN =
  /^(\d[\d.,]*)(?:\s*[-–—~\u2212\u2011]\s*|\s+đến\s+)(\d[\d.,]*)\s*(.*)$/i;
const INVALID_TAIL_START_PATTERN = /^[\d.,+\-–—~\u2212\u2011<>≤≥=]/;
const INVALID_TAIL_OPERATOR_PATTERN = /[<>≤≥~;]/;
const INVALID_TAIL_DEN_PATTERN = /(?:^|\s)đến(?:\s|$)/i;
const INVALID_TAIL_SECOND_RANGE_PATTERN = /\d[\d.,]*\s*[-–—~\u2212\u2011]\s*\d/;

// Kiểm tra phần đơn vị đuôi sau khoảng tham chiếu để không nuốt nhầm chuỗi hỏng hoặc chuỗi đa khoảng
function parseTailUnit(rawTail) {
  const cleanTail = typeof rawTail === "string" ? rawTail.trim() : "";
  if (!cleanTail) {
    return { ok: true, unit: "" };
  }

  if (
    INVALID_TAIL_START_PATTERN.test(cleanTail) ||
    INVALID_TAIL_OPERATOR_PATTERN.test(cleanTail) ||
    INVALID_TAIL_DEN_PATTERN.test(cleanTail) ||
    INVALID_TAIL_SECOND_RANGE_PATTERN.test(cleanTail)
  ) {
    return { ok: false, unit: "" };
  }

  return { ok: true, unit: cleanTail };
}

// Chuẩn hóa tên đơn vị để so khớp chuỗi (chữ thường trước rồi đổi µ/μ/Μ sang u, bỏ khoảng trắng); không quy đổi hệ đơn vị
export function normalizeUnit(rawUnit) {
  if (typeof rawUnit !== "string") {
    return "";
  }

  return rawUnit
    .toLowerCase()
    .replace(/[\u00b5\u03bc]/g, "u")
    .replace(/\s+/g, "");
}

// Tách chuỗi khoảng tham chiếu (a–b, <b, ≤b, <=b, >a, ≥a, >=a, có thể kèm đơn vị ở đuôi) thành { min, max, unit }
export function parseReferenceRange(rawRef) {
  if (typeof rawRef !== "string") {
    return null;
  }

  const trimmed = rawRef.trim();
  if (!trimmed) {
    return null;
  }

  const upperMatch = UPPER_BOUND_PATTERN.exec(trimmed);
  if (upperMatch) {
    const max = parseLabNumber(upperMatch[2]);
    const tail = parseTailUnit(upperMatch[3]);
    if (max === null || !tail.ok) {
      return null;
    }
    return { min: null, max, unit: tail.unit };
  }

  const lowerMatch = LOWER_BOUND_PATTERN.exec(trimmed);
  if (lowerMatch) {
    const min = parseLabNumber(lowerMatch[2]);
    const tail = parseTailUnit(lowerMatch[3]);
    if (min === null || !tail.ok) {
      return null;
    }
    return { min, max: null, unit: tail.unit };
  }

  const rangeMatch = RANGE_PATTERN.exec(trimmed);
  if (rangeMatch) {
    const min = parseLabNumber(rangeMatch[1]);
    const max = parseLabNumber(rangeMatch[2]);
    const tail = parseTailUnit(rangeMatch[3]);
    if (min === null || max === null || min > max || !tail.ok) {
      return null;
    }
    return { min, max, unit: tail.unit };
  }

  return null;
}

// Phân loại giá trị xét nghiệm so với khoảng tham chiếu theo quy tắc thống nhất: đúng bằng cận là "normal"
export function classifyLabValue(input) {
  if (!input || typeof input !== "object") {
    return "unknown";
  }

  const { value, unit = "", reference = "", referenceUnit = "" } = input;
  const num = parseLabNumber(value);
  const range = parseReferenceRange(reference);
  if (num === null || !range) {
    return "unknown";
  }

  const valUnit = normalizeUnit(unit);
  const refUnit = normalizeUnit(referenceUnit) || normalizeUnit(range.unit);

  // Nếu khoảng tham chiếu nêu rõ đơn vị nhưng giá trị đo thiếu đơn vị hoặc lệch đơn vị -> không so sánh
  if (refUnit && !valUnit) {
    return "unknown";
  }
  if (valUnit && refUnit && valUnit !== refUnit) {
    return "unknown";
  }

  if (range.min !== null && num < range.min) {
    return "low";
  }
  if (range.max !== null && num > range.max) {
    return "high";
  }

  return "normal";
}
