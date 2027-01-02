// T131d: phân tích Mục 4d (Nhiệt lưu 3 vùng) trực tiếp từ từng dòng 4d theo nhãn đầu dòng và điền vào 4.1 & B.V.1 (d).
// Không dùng tempRows của bộ đọc nháp để ghi chú nhắc vùng khác không làm nhảy số sang sai vùng; giữ đủ mọi mảnh chưa in.

import { insertAfterPara, setParaRuns } from "./ooxml-edit.js";
import { cleanFinalLine, cleanLines, isBlankLine, textRuns, toParas } from "./viet-y-inline-fill.js";
import { plain, realCell, valueRuns } from "./badt-vitals-parse.js";

export const TEMP_LABELS = { head: "trán", palm: "lòng bàn tay", sole: "lòng bàn chân" };
const TEMP_KEYS = ["head", "palm", "sole"];
const PURE_TEMP_RE = /^(\d+(?:[.,]\d+)?\??)(?:\s*°\s*C)?$/i;
// Chỉ bỏ đúng cờ máy sinh: [ngoài chuẩn < min], [ngoài chuẩn > max], hoặc < / > kèm số; dạng khác giữ nguyên cả dòng
export const AUTO_OUT_BRACKET_RE = /\s*\[\s*ngoài\s+chuẩn\s*\(?\s*[<>]\s*(?:min|max|\d+(?:[.,]\d+)?(?:\s*°\s*C)?)\s*\)?\s*\]/gi;
const AUTO_TEMP_FLAG_RE = /^(?:trong\s+chuẩn|ngoài\s+chuẩn\s*\(\s*[<>]\s*(?:min|max|\d+(?:[.,]\d+)?(?:\s*°\s*C)?)\s*\))(?:\s*\((.+)\))?$/i;
const EMPTY_TOKEN_RE = /\[\s*trống\s*\]|\(\s*trống\s*\)/gi;
const SIDE_PART = "(?:\\s+(trái|phải|T|P)|\\s*\\(\\s*(trái|phải|T|P)\\s*\\))?";
// Bảng nhiệt lưu chỉ có Lòng bàn tay phải; "tay trái" không vào ô lòng bàn tay mà in nguyên dòng (T126h)
const PALM_SIDE_PART = "(?:\\s+(phải|P)|\\s*\\(\\s*(phải|P)\\s*\\))?";
const RANGE_PAREN = "(?:\\s*\\(\\s*(?:chuẩn\\s*)?3\\d(?:[.,]\\d+)?\\s*(?:°\\s*C)?\\s*[-–—]\\s*3\\d(?:[.,]\\d+)?\\s*(?:°\\s*C)?\\s*\\))?";
const ZONE_HEAD_RES = [
  ["head", new RegExp(`^(?:nhiệt(?:\\s+độ)?\\s+)?(?:trán|đầu(?:\\s*\\(\\s*đo\\s+tại\\s+trán\\s*\\))?)${SIDE_PART}${RANGE_PAREN}$`, "i")],
  ["palm", new RegExp(`^(?:nhiệt(?:\\s+độ)?\\s+)?(?:lòng\\s+bàn\\s+tay|bàn\\s+tay|tay)${PALM_SIDE_PART}${RANGE_PAREN}$`, "i")],
  ["sole", new RegExp(`^(?:nhiệt(?:\\s+độ)?\\s+)?(?:lòng\\s+bàn\\s+chân|bàn\\s+chân|chân)${SIDE_PART}${RANGE_PAREN}$`, "i")],
];

const stripAutoOut = (s) => String(s ?? "").replace(AUTO_OUT_BRACKET_RE, "").trim();

// Chỉ đặt vào chỗ số nhiệt khi là đúng MỘT số nhiệt °C (kèm ? hoặc ngoặc vuông không phải [ngoài chuẩn ...])
export function isTempSlotValue(val) {
  if (!val || /°\s*F\b/i.test(val) || /\[\s*ngoài\s+chuẩn\b/i.test(val)) return false;
  return PURE_TEMP_RE.test(val) || /^\d+(?:[.,]\d+)?\s*°\s*C\?$/i.test(val)
    || /^\[[^\]\n;]*\d[^\]\n;]*\]$/.test(val) || /^\d+(?:[.,]\d+)?\??(?:\s*°\s*C)?\s*\[[^\]\n]+\]$/i.test(val);
}

// Chỉ thêm °C khi giá trị là số thuần (hoặc đã có °C); ngoặc vuông giữ nguyên không tự ghép đơn vị
export function formatTempSlotRuns(val, size) {
  const pm = val.match(PURE_TEMP_RE);
  return pm ? valueRuns(pm[1], size) + plain("°C", size) : valueRuns(val, size);
}

// Làm sạch từng mảnh ghi chú sau '|': bỏ [trống], bỏ cờ máy "trong chuẩn" và "ngoài chuẩn (< min|> max)"
function cleanTempNoteSeg(rawSeg) {
  const stripped = stripAutoOut(rawSeg).replace(EMPTY_TOKEN_RE, "").replace(/\s+/g, " ").trim();
  const v = realCell(stripped);
  if (!v) return "";
  const m = v.match(AUTO_TEMP_FLAG_RE);
  return m ? realCell(String(m[1] ?? "").replace(EMPTY_TOKEN_RE, "").trim()) : v;
}

// Dọn cờ máy "trong chuẩn" đứng riêng giữa '|' và "[trống]" khi in lại dòng nguồn xuống dưới
function cleanExtraTempLine(line) {
  return stripAutoOut(line)
    .replace(/\|\s*trong\s+chuẩn\s*(?=\|)/gi, "")
    .replace(/\|\s*trong\s+chuẩn\s*$/gi, "")
    .replace(/(?:\[\s*trống\s*\]|\(\s*trống\s*\))\s*\|\s*/gi, "")
    .replace(/\s*\|\s*(?:\[\s*trống\s*\]|\(\s*trống\s*\))/gi, "")
    .replace(/\s*(?:\[\s*trống\s*\]|\(\s*trống\s*\))/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Khớp trọn nhãn đầu dòng trước ':', '=' hoặc '|' đầu tiên với 3 vùng chuẩn (kèm trái/phải và khoảng chuẩn nếu có)
function matchZoneHead(headText) {
  if (!headText) return null;
  for (const [key, re] of ZONE_HEAD_RES) {
    const m = headText.match(re);
    if (m) return { key, hasSide: Boolean(m[1] || m[2]) };
  }
  return null;
}

// Đọc trực tiếp các dòng 4d (trừ dòng tham chiếu): dòng đầu tiên của vùng có số hợp lệ vào chỗ số, còn mảnh chưa in thì giữ dòng nguồn
export function parseSec4dTemp(sec4dLines = [], tempReferenceLines = []) {
  const refSet = new Set(tempReferenceLines ?? []);
  const slotMap = Object.fromEntries(TEMP_KEYS.map((key) => [key, { key, slotVal: "", cleanNote: "" }]));
  const extras = [];

  for (const raw of sec4dLines ?? []) {
    if (refSet.has(raw)) continue;
    const line = cleanFinalLine(raw);
    if (isBlankLine(line)) continue;

    const sepIdx = line.search(/[:=|]/);
    const zone = sepIdx > 0 ? matchZoneHead(line.slice(0, sepIdx).trim()) : null;
    if (!zone) {
      const cleaned = cleanExtraTempLine(line);
      if (cleaned && !isBlankLine(cleaned)) extras.push(cleaned);
      continue;
    }

    const cells = line.slice(sepIdx + 1).trim().split("|").map((s) => s.trim());
    const hasCustomOutBracket = cells.some((c) => /\[\s*ngoài\s+chuẩn\b/i.test(stripAutoOut(c)));
    if (hasCustomOutBracket) {
      const cleaned = cleanExtraTempLine(line);
      if (cleaned && !isBlankLine(cleaned)) extras.push(cleaned);
      continue;
    }

    const valCell = realCell(stripAutoOut(cells[0]));
    const noteParts = cells.slice(1).map(cleanTempNoteSeg).filter(Boolean);
    if (!valCell && noteParts.length === 0) continue;

    const canFillSlot = !slotMap[zone.key].slotVal && isTempSlotValue(valCell) && !noteParts.some(isTempSlotValue);
    if (canFillSlot) {
      slotMap[zone.key] = { key: zone.key, slotVal: valCell, cleanNote: noteParts.join("; ") };
      if (!zone.hasSide) continue;
    }

    const cleaned = cleanExtraTempLine(line);
    if (cleaned && !isBlankLine(cleaned)) extras.push(cleaned);
  }

  const slots = TEMP_KEYS.map((k) => slotMap[k]);
  return {
    slots,
    hasTemp: slots.some((r) => Boolean(r.slotVal)),
    tailLines: [...extras, ...cleanLines(tempReferenceLines)],
  };
}

// Điền dòng "- Nhiệt lưu:" (37080170) và các dòng nhiệt dư / tham chiếu ở A.IV 4.1
export function fillBadtTemp41(xml, temp, size) {
  let out = xml;
  if (temp.hasTemp) {
    const parts = temp.slots.map((r) => {
      const valXml = r.slotVal ? formatTempSlotRuns(r.slotVal, size) : plain("……", size);
      const noteXml = r.cleanNote ? plain(" (", size) + textRuns(r.cleanNote, size) + plain(")", size) : "";
      return plain(`${TEMP_LABELS[r.key]} `, size) + valXml + noteXml;
    });
    out = setParaRuns(out, "37080170", plain("- Nhiệt lưu: ", size) + parts.join(plain("; ", size)));
  }
  return temp.tailLines.length > 0 ? insertAfterPara(out, "37080170", toParas(temp.tailLines, size)) : out;
}

// Điền dòng "(d) Nhiệt Lưu chuẩn / không chuẩn:" (490FCBA1) ở B.V.1 (d)
export function fillBadtTempB5(xml, temp, size) {
  const dVals = temp.hasTemp
    ? temp.slots.map((r) => (r.slotVal ? plain(`${TEMP_LABELS[r.key]} `, size) + formatTempSlotRuns(r.slotVal, size) : plain(`${TEMP_LABELS[r.key]} ……`, size))).join(plain(" / ", size))
    : plain("…… / …… / ……", size);
  return setParaRuns(xml, "490FCBA1", plain("(d) Nhiệt Lưu chuẩn / không chuẩn: ", size) + dVals);
}
