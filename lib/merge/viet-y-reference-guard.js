// Bộ lọc dùng chung cho parser phiếu và extractor Bộ tứ chuẩn Việt Y:
// chặn số tham chiếu/khoảng chuẩn hiện thành trị số đo, kiểm tra biên huyết áp và phạm vi theo ô '|'.

import { normalizeNoAccent } from "./pii-and-rx-guard.js";

// Từ khóa nhận diện vùng tham chiếu (đã bỏ dấu, không phân biệt hoa thường)
const REF_KEYWORD_NORM_RE =
  /(?:^|[^a-z0-9])(?:tham\s*chieu|who|ref|bt|normal|chuan|binh\s*thuong|muc\s*tieu|target|range|nguong)(?=$|[^a-z0-9])|(?:^|[^a-z0-9])n\s*:/;

const DO_PREFIX_RE = /(?:^|[^\p{L}\p{N}])đo\s*$/iu;
const BP_CANDIDATE_RE = /(\d{2,3}\s*\/\s*(?:\[\d{2,3}\?\]|\d{2,3}))/g;

// Kiểm tra chuỗi có chứa từ khóa tham chiếu chuẩn hay không
export function hasReferenceKeyword(segment) {
  return REF_KEYWORD_NORM_RE.test(normalizeNoAccent(segment));
}

// Loại bỏ cụm ngoặc đơn chứa từ khóa tham chiếu để tránh lấy nhầm làm kết quả đo (bỏ qua ngoặc lồng/quá dài để tránh chậm bậc hai)
export function stripReferenceParens(text) {
  return String(text ?? "").replace(/\([^()\n]{0,200}\)/g, (seg) => (hasReferenceKeyword(seg) ? "" : seg));
}

// Tách đúng ô chứa vị trí index theo ký tự '|' để chỉ xét từ khóa tham chiếu trong ô của giá trị đó (M4)
export function getCellAt(line, index) {
  const s = String(line ?? "");
  const leftBar = s.lastIndexOf("|", Math.max(0, index - 1));
  const rightBar = s.indexOf("|", index);
  const start = leftBar === -1 ? 0 : leftBar + 1;
  const end = rightBar === -1 ? s.length : rightBar;
  return { cell: s.slice(start, end), offsetInCell: index - start };
}

// Từ chối số nằm trong khoảng giá trị dạng "a - b" hoặc "a – b" (C5/C6)
export function isRangeNumber(text, startIndex, length) {
  const s = String(text ?? "");
  const before = s.slice(0, startIndex);
  const after = s.slice(startIndex + length);
  return /\d\s*[-–]\s*$/.test(before) || /^\s*[-–]\s*\d/.test(after);
}

// Kiểm tra số nằm ngay sau chữ "đo" (ví dụ ngày "đo 10/12") để bỏ qua (M1)
export function isPrecededByDoWord(text, startIndex) {
  return DO_PREFIX_RE.test(String(text ?? "").slice(0, startIndex));
}

// Kiểm tra tính hợp lệ của huyết áp: tâm thu 70–260, tâm trương 30–160 và tâm thu > tâm trương (M1)
export function isValidBloodPressure(rawBp) {
  const compact = String(rawBp ?? "").replace(/\s+/g, "");
  const m = compact.match(/^(\d{2,3})\/(?:\[(\d{2,3})\?\]|(\d{2,3}))$/);
  if (!m) return false;
  const sys = Number(m[1]);
  const dia = Number(m[2] ?? m[3]);
  return sys >= 70 && sys <= 260 && dia >= 30 && dia <= 160 && sys > dia;
}

// Tìm cặp huyết áp hợp lệ đầu tiên trong một ô đã cắt theo '|' (bỏ tham chiếu, bỏ khoảng, bỏ số sau "đo")
export function findValidBpInCell(cell, { rejectIfCellHasRef = false, isOld } = {}) {
  const s = String(cell ?? "");
  if (rejectIfCellHasRef && hasReferenceKeyword(s)) return "";
  for (const m of s.matchAll(BP_CANDIDATE_RE)) {
    const idx = m.index ?? 0;
    // Huyết áp chung: bỏ số đích / số cũ (bộ lọc do nơi gọi truyền vào). Xét trước vì rẻ, dòng dài không chậm
    if (isOld?.(s, idx, idx + m[1].length)) continue;
    if (hasReferenceKeyword(s.slice(0, idx))) continue;
    if (isPrecededByDoWord(s, idx)) continue;
    if (isRangeNumber(s, idx, m[1].length)) continue;
    const compact = m[1].replace(/\s+/g, "");
    if (!isValidBloodPressure(compact)) continue;
    return compact;
  }
  return "";
}

// Kiểm tra một giá trị số/thẻ khớp regex tại vị trí trong dòng có an toàn (không thuộc tham chiếu, không phải khoảng) hay không
export function isSafeMeasuredMatch(line, matchStart, rawValue, { rejectIfCellHasRef = false } = {}) {
  const { cell, offsetInCell } = getCellAt(line, matchStart);
  if (rejectIfCellHasRef && hasReferenceKeyword(cell)) return false;
  if (hasReferenceKeyword(cell.slice(0, offsetInCell))) return false;
  if (isRangeNumber(cell, offsetInCell, String(rawValue ?? "").length)) return false;
  return true;
}

// Khớp regex nhóm 1 và trả giá trị chỉ khi vị trí khớp an toàn (không phải số tham chiếu hay khoảng a - b)
export function matchSafeGroup(line, re, opts) {
  const m = String(line ?? "").match(re);
  if (!m?.[1]) return "";
  const idx = m.index + m[0].lastIndexOf(m[1]);
  return isSafeMeasuredMatch(line, idx, m[1], opts) ? m[1] : "";
}

// Trích SpO2 an toàn từ một dòng (50–100%, bỏ qua tham chiếu và khoảng a - b)
const SPO2_LINE_RE = /(?:SpO2|SpO₂)\s*[:=]?\s*(?:\(viết tay\)\s*)?(\d{2,3}(?:[.,]\d+)?)\s*%?/i;
export function extractSafeSpo2(line, parseDecimal) {
  const raw = matchSafeGroup(line, SPO2_LINE_RE);
  if (!raw) return "";
  const num = parseDecimal(raw);
  return num !== null && num >= 50 && num <= 100 ? `${raw}%` : "";
}

// Làm sạch ô PR: chỉ chấp nhận số 2–3 chữ số hoặc thẻ chưa chắc [...?] (M3)
export function cleanPrValue(raw, cleanCellText) {
  const val = cleanCellText(raw);
  return /^(?:\d{2,3}|\[[^\]\n]+\?\])$/.test(val) ? val : "";
}
