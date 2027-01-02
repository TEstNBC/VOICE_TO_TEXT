// Bộ tách vế và phân tích 3 hàng Bảng Nhiệt Lưu (4d).
// Tách riêng khỏi viet-y-draft-parser.js để giữ mỗi tệp dưới 200 dòng và dùng chung cho khung sửa tờ Word (T126f).

import { TEMP_ZONES } from "./constants.js";
import { UNCERTAIN_CELL_RE } from "./viet-y-draft-parser-helpers.js";

// Đếm vùng trên từng vế: nhận thêm "tay" đứng một mình và "đầu" ở đầu vế; loại tay trái (trái, T, (T), (trái)) vì bảng chỉ có Lòng bàn tay phải
const ZONE_CLAUSE_MATCHERS = {
  head: /đầu\s*\(đo|(?<!\p{L})trán(?!\p{L})|^[-*•–—\s]*(?:nhiệt(?:\s+độ)?\s+)?đầu(?!\p{L})/iu,
  palm: /(?<!\p{L})tay(?!\p{L})(?!\s+(?:trái|t)(?!\p{L})|\s*\(\s*(?:trái|t)\s*\))/iu,
  sole: /(?<!\p{L})chân(?!\p{L})/iu,
};

// Quét vùng khác xuất hiện dạng "nhãn vùng: số" hoặc "nhãn vùng = số" trong phần giá trị (bỏ qua ghi chú sau | và trong ngoặc) (T126h)
const OTHER_ZONE_VALUE_RES = {
  head: /(?<!\p{L})(?:trán|đầu)(?:\s+(?:phải|trái))?(?!\p{L})\s*[:=]\s*(?:\[[^\]\n]*\d|\d)/iu,
  palm: /(?<!\p{L})(?:(?:lòng\s+)?bàn\s+)?tay(?:\s+(?:phải|trái))?(?!\p{L})\s*[:=]\s*(?:\[[^\]\n]*\d|\d)/iu,
  sole: /(?<!\p{L})(?:(?:lòng\s+)?bàn\s+)?chân(?:\s+(?:phải|trái))?(?!\p{L})\s*[:=]\s*(?:\[[^\]\n]*\d|\d)/iu,
};

// Nhãn trần không kèm ghi chú khác (vd: "Trán", "lòng bàn tay") để chỉ bỏ cả dòng khi nhãn trần đứng trước vế có số (T126g)
const BARE_TEMP_LABEL_RE =
  /^[-*•–—\s]*(?:(?:nhiệt(?:\s+độ)?|đo)\s+)?(?:tại\s+)?(?:đầu(?:\s*\(\s*đo(?:\s+tại)?\s+trán\s*\))?|trán|(?:lòng\s+)?bàn\s+tay|tay|(?:lòng\s+)?bàn\s+chân|chân)(?:\s+(?:phải|trái))?(?:\s*\([^)\n]*\))?\s*$/iu;

// Tách các vế nhiệt trên cùng một dòng; bỏ \s* ở đầu mỗi nhánh để tránh chậm trên chuỗi khoảng trắng dài (T126f)
// Chỉ tách sau ; , | khi phía sau bắt đầu bằng tên vùng nhiệt để không cắt nhầm dấu ";" trong ghi chú của một vùng
const TEMP_ZONE_START_SRC =
  "(?:[-*•–—]\\s*)?(?:(?:nhiệt(?:\\s+độ)?|đo)\\s+)?(?:đầu(?:\\s*\\(đo|\\s*[:=|]|(?!\\p{L}))|(?<!\\p{L})trán(?!\\p{L})|(?:lòng\\s*)?bàn\\s*tay(?!\\p{L})|(?<!\\p{L})tay(?:\\s*(?:phải|trái))?(?!\\p{L})|(?:lòng\\s*)?bàn\\s*chân(?!\\p{L})|(?<!\\p{L})chân(?!\\p{L}))";
export const TEMP_MULTI_SPLIT_RE = new RegExp(`[;,|](?=\\s*${TEMP_ZONE_START_SRC})`, "iu");
const TEMP_MULTI_CAPTURE_RE = new RegExp(`([;,|])(?=\\s*${TEMP_ZONE_START_SRC})`, "iu");

const LEADING_TEMP_VAL_RE = /^(?:\[[^\]\n]+\]|\d+(?:[.,]\d+)?(?:\s*°\s*C)?)/i;
const HAS_TEMP_VALUE_RE = /\d|\[[^\]\n]*(?:\?|không\s+rõ|trống|chưa\s+có)[^\]\n]*\]|(?<!\p{L})trống(?!\p{L})/iu;
const TEMP_SOURCE_TAG_RE = /\[Nguồn:[^\]]+\]/gi;

function matchZones(text, matchers) {
  return TEMP_ZONES.filter((z) => matchers[z.key].test(text)).map((z) => z.key);
}

// Kiểm tra vế có số đo / [trống] / [?] hay không (bỏ nhãn nguồn và khoảng chuẩn °C trong ngoặc)
function hasClauseValue(part) {
  const clean = String(part ?? "").replace(TEMP_SOURCE_TAG_RE, "");
  const sep = clean.search(/[:=|]/);
  if (sep >= 0) return HAS_TEMP_VALUE_RE.test(clean.slice(sep + 1));
  return HAS_TEMP_VALUE_RE.test(clean.replace(/\([^)\n]*°\s*C[^)\n]*\)/gi, ""));
}

// Vế chỉ có nhãn trần mà không có số (vd: "Trán" trong "Trán, bàn tay: 36,5")
function isBareLabelOnlyClause(part) {
  const clean = String(part ?? "").replace(TEMP_SOURCE_TAG_RE, "").trim();
  return !hasClauseValue(clean) && BARE_TEMP_LABEL_RE.test(clean);
}

// Vế sau dấu tách chỉ được tách riêng khi có nhãn kèm : / = / | rồi tới giá trị (để ghi chú có số như "| tay run nhẹ 2 bên" nối lại vào vế trước)
function hasLabeledClauseValue(part) {
  const clean = String(part ?? "").replace(TEMP_SOURCE_TAG_RE, "");
  const sep = clean.search(/[:=|]/);
  return sep > 0 && HAS_TEMP_VALUE_RE.test(clean.slice(sep + 1));
}

// Tách một dòng nhiệt thành các vế riêng; vế không có nhãn kèm giá trị đứng sau vế đã có số là ghi chú nên nối lại vào vế trước (T126g, T126h)
export function splitTempClauses(line) {
  const tokens = String(line ?? "").split(TEMP_MULTI_CAPTURE_RE);
  const clauses = [];
  if (tokens[0]?.trim()) clauses.push(tokens[0]);
  for (let i = 1; i < tokens.length; i += 2) {
    const sep = tokens[i];
    const seg = tokens[i + 1] ?? "";
    if (!seg.trim()) continue;
    if (clauses.length > 0 && hasClauseValue(clauses[clauses.length - 1]) && !hasLabeledClauseValue(seg)) {
      clauses[clauses.length - 1] += sep + seg;
    } else {
      clauses.push(seg);
    }
  }
  return clauses.map((s) => s.trim()).filter(Boolean);
}

// Kiểm tra dòng có nhắc nhãn vùng zoneKey hay không (chỉ xét phần nhãn trước : = | của từng vế để không khớp ghi chú)
export function hasTempZoneLabel(line, zoneKey) {
  const matcher = ZONE_CLAUSE_MATCHERS[zoneKey];
  if (!matcher) return false;
  return splitTempClauses(line).some((part) => {
    const sep = part.search(/[:=|]/);
    return matcher.test(sep >= 0 ? part.slice(0, sep) : part);
  });
}

// Tách dòng gộp nhiều vùng thành từng dòng riêng, giữ nguyên thụt đầu dòng, số, ghi chú và nhãn nguồn
export function splitMergedTempLine(line) {
  const raw = String(line ?? "");
  const indent = raw.match(/^\s*/)?.[0] ?? "";
  const parts = splitTempClauses(raw);
  if (parts.length <= 1 || parts.some((p) => /\[[^\]]*$/.test(p))) return null;
  return parts.map((p) => `${indent}${p}`);
}

// Kiểm tra một vế có nhãn trước : / = / | thuộc đúng zoneKey; chỉ loại khi phần giá trị (bỏ ghi chú sau | và trong ngoặc) có nhãn vùng khác kèm : hoặc = rồi tới số (T126h)
function isValidTempClauseForZone(part, zoneKey) {
  const sep = part.search(/[:=|]/);
  if (sep <= 0) return false;
  const labelZones = matchZones(part.slice(0, sep), ZONE_CLAUSE_MATCHERS);
  if (labelZones.length !== 1 || labelZones[0] !== zoneKey) return false;
  const body = part.slice(sep + 1).trim();
  const valuePart = body.replace(LEADING_TEMP_VAL_RE, "").split("|")[0].replace(/\([^)\n]*\)/g, "");
  return !TEMP_ZONES.some((z) => z.key !== zoneKey && OTHER_ZONE_VALUE_RES[z.key].test(valuePart));
}

// Luôn tách vế TRƯỚC rồi mới đếm vùng ở từng vế để tránh số của vùng này rơi sang vùng khác (T126f, T126g)
export function extractTempSegmentForZone(line, zoneKey) {
  const stripped = String(line ?? "").replace(TEMP_SOURCE_TAG_RE, "").trim();
  if (!stripped) return null;
  const parts = splitTempClauses(stripped);
  if (parts.length === 0) return null;

  if (parts.length > 1) {
    // Chỉ để trống cả dòng khi nhãn trần không có số đứng TRƯỚC một vế có số (vd: "Trán, bàn tay: 36,5")
    const hasLeadingBareLabel = parts.some(
      (part, idx) => isBareLabelOnlyClause(part) && parts.slice(idx + 1).some(hasClauseValue)
    );
    if (hasLeadingBareLabel) return null;
    return parts.find((part) => isValidTempClauseForZone(part, zoneKey)) ?? null;
  }

  const single = parts[0];
  if (single.search(/[:=|]/) >= 0) {
    return isValidTempClauseForZone(single, zoneKey) ? single : null;
  }
  const singleZones = matchZones(single, ZONE_CLAUSE_MATCHERS);
  return singleZones.length === 1 && singleZones[0] === zoneKey ? single : null;
}

// Phân tích 3 hàng Bảng Nhiệt Lưu và gắn cờ outOfRange nếu ngoài khoảng chuẩn từng vùng
export function parseTempRows(sec4dLines, { parseDecimal, normalizeCellText, splitPipeValues }) {
  return TEMP_ZONES.map((zone) => {
    let stripped = null;
    for (const item of sec4dLines) {
      stripped = extractTempSegmentForZone(item, zone.key);
      if (stripped) break;
    }
    if (!stripped) return { ...zone, tempRaw: "[trống]", outOfRange: false, isEmpty: true, note: "" };

    let rawTemp = "";
    let note = "";
    if (stripped.includes("|")) {
      const { hasColonValue, values } = splitPipeValues(stripped);
      rawTemp = values[0] ?? "";
      note = (hasColonValue ? values.slice(1) : values.slice(2)).filter(Boolean).join(" · ");
    } else {
      rawTemp = stripped.split(/[:=]/).slice(1).join(":").trim();
    }

    const displayVal = normalizeCellText(rawTemp);
    if (displayVal === "[trống]") return { ...zone, tempRaw: "[trống]", outOfRange: false, isEmpty: true, note };
    if (UNCERTAIN_CELL_RE.test(displayVal)) return { ...zone, tempRaw: displayVal, outOfRange: false, isEmpty: false, note };
    const numMatch = displayVal.match(/(3\d(?:[.,]\d{1,2})?|4[0-3](?:[.,]\d{1,2})?)/);
    const num = numMatch ? parseDecimal(numMatch[1]) : null;
    return { ...zone, tempRaw: displayVal, outOfRange: num !== null && (num < zone.min || num > zone.max), isEmpty: false, note };
  });
}
