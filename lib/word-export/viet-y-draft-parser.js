// Bộ phân tích bản nháp hồ sơ thành các mục chuẩn Bệnh án Việt Y (1/..6/, Nhiệt 3 vùng, PI 8 kinh, Phụ lục A).
// Tương thích ngược 100%: bản nháp tự do kiểu cũ (không có tiêu đề 1/..6/) được đưa trọn vẹn vào Mục 2a.

import { extractUncertainOcrItems } from "../ocr/uncertain-markers.js";
import { PI_MERIDIANS, TEMP_ZONES } from "./constants.js";

const MAJOR_SECTION_RULES = [
  ["sec1", /^(?:[-*•#]\s*)?1\s*\/\s*/i],
  ["sec2a", /^(?:[-*•#]\s*)?2\s*\/\s*/i],
  ["sec3Notes", /^(?:[-*•#]\s*)?3\s*\/\s*/i],
  ["sec4a", /^(?:[-*•#]\s*)?4\s*\/\s*/i],
  ["sec5", /^(?:[-*•#]\s*)?5\s*\/\s*/i],
  ["sec6", /^(?:[-*•#]\s*)?6\s*\/\s*/i],
  ["skip", /^(?:[-*•#]\s*)?PHỤ\s+LỤC\s*[AB]\b/i],
];

const SUB_BUCKET_RULES = {
  sec2: [
    ["sec2a", /^(?:[-*•]\s*)?(?:\(a\)|2a\b|Nguyên nhân đến khám)/i],
    ["sec2b", /^(?:[-*•]\s*)?(?:\(b\)|2b\b|Đề nghị|Ưu tiên của BN|Quý BN quan tâm)/i],
    ["sec2c", /^(?:[-*•]\s*)?(?:\(c\)|2c\b|Bảng\s*Stick)/i],
  ],
  sec4: [
    ["sec4a", /^(?:[-*•]\s*)?(?:\(a\)|4a\b|Áp huyết|Huyết áp|Chuẩn\s*I\b)/i],
    ["sec4b", /^(?:[-*•]\s*)?(?:\(b\)|4b\b|pH\s+nước|Chuẩn\s*II\b.*pH)/i],
    ["sec4c", /^(?:[-*•]\s*)?(?:\(c\)|4c\b|Glucose)/i],
    ["sec4dLines", /^(?:[-*•]\s*)?(?:\(d\)|4d\b|Bảng\s*Nhiệt|Nhiệt\s*lưu|Chuẩn\s*III\b)/i],
    ["sec4eLines", /^(?:[-*•]\s*)?(?:\(e\)|4e\b|Bảng\s*PI|Lưu\s*lượng\s*thẩm\s*thấu|Chuẩn\s*IV\b)/i],
    ["sec4fg", /^(?:[-*•]\s*)?(?:\([fg]\)|4[fg]\b|HCH|Tiêm\s*vaccin|Tóm\s*lược|Tiền\s*sử|Ưu\s*tiên\s*cắt)/i],
  ],
};

const SKIP_YBS_RE = /^[-•*]?\s*YBS\s+(?:kết luận|nhận định)\s*[:=]\s*\[BS[^\]]*\]\s*$/i;
const SKIP_LINE_PATTERNS = {
  sec3Notes: /\[Nguồn:\s*xét nghiệm\]\s*$/i,
  sec4a: SKIP_YBS_RE,
  sec4b: SKIP_YBS_RE,
  sec4c: SKIP_YBS_RE,
  sec5: /^[-•*]?\s*Bảng\s+Lục\s+bộ[^\n]*\[BS[^\]]*\]\s*$/i,
  sec6: /^[-•*]?\s*(?:\(1\)\s*[–-]\s*\(10\)[^\n]*\[BS[^\]]*\]|Mục\s*7\s*\/\s*[–-]\s*12\s*\/[^\n]*)\s*$/i,
};

// Dòng tham chiếu của mục 4d: tách riêng để không bao giờ bị đọc thành số đo nhiệt
const TEMP_REFERENCE_RE = /^[^\p{L}\p{N}]*Tham chiếu(?: ghi trong nguồn|\s*:)/iu;
const TEMP_MATCHERS = { head: /đầu\s*\(đo|\btrán\b|^[-*•\s]*đầu\b/i, palm: /bàn\s*tay|tay\s*phải/i, sole: /bàn\s*chân|chân/i };
const PI_MATCHERS = {
  phoi: /phổi|phoi|phế/i, tambao: /tâm\s*bào|tam\s*bao/i, daitrang: /đ\.?\s*tràng|đại\s*tràng|đại\s*trường|dai\s*trang|d\.?\s*trang/i,
  cotim: /cơ\s*tim|co\s*tim|(?<!\p{L})tâm(?!\s*bào)/iu, canty: /can\s*[-–]?\s*t[ỳì]|can\s*ty|\bcan\b/i, daday: /dạ\s*dày|da\s*day/i,
  than: /thận|than/i, mat: /\bmật\s*\(|\bmật\b(?!\s*độ)|\bmat\s*\(|\bđởm\b/i,
};

// Xác định tiểu mục trong Mục 2 và Mục 4 khi gặp dòng đánh dấu (a), (b), (c)...
function detectSubBucket(line, currentBucket) {
  const group = currentBucket.startsWith("sec2") ? SUB_BUCKET_RULES.sec2 : currentBucket.startsWith("sec4") ? SUB_BUCKET_RULES.sec4 : null;
  const hit = group?.find(([, re]) => re.test(line));
  return hit ? hit[0] : null;
}

const UNCERTAIN_CELL_RE = /\[[^\]\n]*(?:\?|không\s+rõ)[^\]\n]*\]/i;
const GENERIC_MARKER_RE = /^\[\s*(?:(?:chữ\s*)?không\s+rõ|\?)\s*\]$/i;

// Kiểm tra một chuỗi số Việt Nam sang số thực hữu hạn (trả null nếu rỗng/trống/không hợp lệ)
function parseDecimal(raw) {
  const cleaned = String(raw ?? "").replace(/[^\d.,-]/g, "").replace(",", ".").trim();
  if (!cleaned || !/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

// Chuẩn hóa giá trị ô bảng: bỏ nhãn nguồn/ngoài chuẩn, trả "[trống]" nếu là (trống)/trống/rỗng
function normalizeCellText(raw) {
  const text = String(raw ?? "").replace(/\[Nguồn:[^\]]+\]/gi, "").replace(/\[ngoài chuẩn[^\]]*\]/gi, "").trim();
  return !text || /^[\[(]?trống[\])]?$/i.test(text) || text === "—" ? "[trống]" : text;
}

// Tách danh sách giá trị cột từ dòng có chứa dấu | (hỗ trợ cả dạng "Nhãn: val1 | val2" lẫn "Nhãn | val1 | val2")
function splitPipeValues(line) {
  const parts = line.split("|").map((s) => s.trim());
  const afterColon = parts[0].includes(":") ? parts[0].split(":").slice(1).join(":").trim() : "";
  return { hasColonValue: Boolean(afterColon), values: afterColon ? [afterColon, ...parts.slice(1)] : parts.slice(1) };
}

// Trích thông số nhân trắc học an toàn (không PII) từ Mục 1
function extractSec1Metrics(sec1Lines) {
  const joined = sec1Lines.join("\n");
  const getVal = (re) => joined.match(re)?.[1]?.replace(/\[Nguồn:[^\]]+\]/gi, "").trim() ?? "";
  const weightText = getVal(/(?:Thể\s*trọng|Cân\s*nặng)\s*:\s*([^|\n\[]+)/i);
  const heightText = getVal(/Chiều\s*cao\s*:\s*([^|\n\[]+)/i);
  let bmiText = getVal(/\bBMI\s*:\s*([^|\n\[]+)/i);
  const weightKg = parseDecimal(weightText);
  const heightRaw = parseDecimal(heightText);
  const heightM = heightRaw ? (/\bcm\b/i.test(heightText) || heightRaw >= 50 ? heightRaw / 100 : heightRaw) : null;
  if (!bmiText && weightKg && heightM && heightM >= 0.5 && heightM <= 2.5) bmiText = (weightKg / heightM ** 2).toFixed(1).replace(".", ",");
  return { weightText, heightText, bmiText, birthYearText: getVal(/Năm\s*sinh\s*:\s*([^|\n\[]+)/i), examDateText: getVal(/Ngày\s*khám\s*:\s*([^|\n\[]+)/i) };
}

// Phân tích 3 hàng Bảng Nhiệt Lưu và gắn cờ outOfRange nếu ngoài khoảng chuẩn từng vùng
function parseTempRows(sec4dLines) {
  return TEMP_ZONES.map((zone) => {
    const line = sec4dLines.find((item) => TEMP_MATCHERS[zone.key].test(item));
    if (!line) return { ...zone, tempRaw: "[trống]", outOfRange: false, isEmpty: true, note: "" };

    const stripped = line.replace(/\[Nguồn:[^\]]+\]/gi, "").trim();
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

// Phân tích 8 hàng Bảng PI: ô có nhãn vào đúng cột, ô không nhãn xếp theo thứ tự; gắn cờ PI(T)/PI(P) ngoài ngưỡng
function parsePiRows(sec4eLines) {
  const labelRes = [
    /^(?:PI\s*[.(]?\s*)?(?:T|Trái)\)?<?\s*[:=]\s*/i, /^(?:PI\s*[.(]?\s*)?(?:P|Phải)\)?<?\s*[:=]\s*/i,
    /^PR\s*[.(]?\s*(?:T|Trái)\)?<?\s*[:=]\s*/i, /^PR\s*[.(]?\s*(?:P|Phải)\)?<?\s*[:=]\s*/i, /^(?:S[oó]ng(?:\s+không\s+đều)?|wave)\s*[:=]\s*/i,
  ];
  return PI_MERIDIANS.map((meridian) => {
    const line = sec4eLines.find((item) => PI_MATCHERS[meridian.key].test(item));
    if (!line) return { ...meridian, piLeft: "[trống]", piRight: "[trống]", prLeft: "[trống]", prRight: "[trống]", wave: "[trống]", piLeftOut: false, piRightOut: false };
    const clean = line.replace(/\[Nguồn:[^\]]+\]/gi, "").trim();
    const pick = (re) => normalizeCellText(clean.match(re)?.[1] ?? "");
    const cols = Array(5).fill("[trống]");
    if (clean.includes("|")) {
      const used = Array(5).fill(false), rest = [];
      for (const c of splitPipeValues(clean).values) { const i = labelRes.findIndex((re) => re.test(c)); if (i >= 0) { cols[i] = normalizeCellText(c.replace(labelRes[i], "")); used[i] = true; } else rest.push(c); }
      for (const c of rest) { const i = used.indexOf(false); if (i < 0) break; cols[i] = normalizeCellText(c); used[i] = true; }
    } else cols.splice(0, 5, pick(/PI\s*[.(]?\s*T\)?<?\s*[:=]\s*([^\s,;|/]+(?:\s*\?)?)/i), pick(/PI\s*[.(]?\s*P\)?<?\s*[:=]\s*([^\s,;|/]+(?:\s*\?)?)/i), pick(/PR\s*[.(]?\s*T\)?\s*[:=]\s*([^\s,;|/]+)/i), pick(/PR\s*[.(]?\s*P\)?\s*[:=]\s*([^\s,;|/]+)/i), pick(/(?:S[oó]ng(?:\s+không\s+đều)?|wave)\s*[:=]\s*([^|;\n]+)/i));
    const [piLeft, piRight, prLeft, prRight, wave] = cols;
    const isOut = (val) => { if (val === "[trống]" || UNCERTAIN_CELL_RE.test(val)) return false; const num = parseDecimal(val); return num !== null && (num <= meridian.min || num >= meridian.max); };
    return { ...meridian, piLeft, piRight, prLeft, prRight, wave, piLeftOut: isOut(piLeft), piRightOut: isOut(piRight) };
  });
}

// Lọc trùng Phụ lục A: không quét khối PHỤ LỤC, khử thẻ cụ thể lặp giữa bullet 2a và các mục tổng hợp 4–6
function buildUniqueUncertainItems(bodyLines) {
  const rawItems = extractUncertainOcrItems(bodyLines.join("\n"));
  const isPulseSummary = (ln) => /^Định\s+danh\s+mạch\s+viết\s+tay\s*:/i.test(bodyLines[ln - 1] ?? "");
  const nonSummaryMarkers = new Set(rawItems.filter((it) => !isPulseSummary(it.lineNumber)).map((it) => it.marker));
  const [seenPairs, seenSpecific] = [new Set(), new Set()];
  return rawItems.filter((it) => {
    if (isPulseSummary(it.lineNumber) && nonSummaryMarkers.has(it.marker)) return false;
    const pairKey = `${it.contextLabel}|${it.marker}`;
    if (seenPairs.has(pairKey)) return false;
    if (!GENERIC_MARKER_RE.test(it.marker)) {
      if (seenSpecific.has(it.marker)) return false;
      seenSpecific.add(it.marker);
    }
    seenPairs.add(pairKey);
    return true;
  });
}

// Hàm thuần phân tách draftLines thành cấu trúc Việt Y và quét danh sách chữ viết tay chưa chắc cho Phụ lục A
export function parseDraftForVietYTemplate(draftLines = []) {
  const meaningful = (Array.isArray(draftLines) ? draftLines : []).map((l) => String(l ?? "").trim()).filter((l) => l !== "" && !/^─+$/.test(l));
  const hasVietYStructure = meaningful.some((line) => /^(?:[-*•#]\s*)?[1-6]\s*\/\s*/i.test(line));
  const buckets = { sec1: [], sec2a: [], sec2b: [], sec2c: [], sec3Notes: [], sec4a: [], sec4b: [], sec4c: [], sec4dLines: [], sec4eLines: [], sec4fg: [], sec5: [], sec6: [], skip: [] };
  const bodyLines = [];

  if (!hasVietYStructure) {
    buckets.sec2a = meaningful;
    bodyLines.push(...meaningful);
  } else {
    let active = "sec2a";
    for (const line of meaningful) {
      const major = MAJOR_SECTION_RULES.find(([, re]) => re.test(line));
      const sub = major ? null : detectSubBucket(line, active);
      if (major) active = major[0];
      else if (sub) active = sub;
      if (active === "skip") continue;

      bodyLines.push(line);
      const shouldPush = major ? line.includes("[Nguồn:") : sub ? line.includes("[Nguồn:") || /:/.test(line) : true;
      const skipRe = SKIP_LINE_PATTERNS[active];
      if (shouldPush && !(skipRe && skipRe.test(line))) buckets[active].push(line);
    }
  }

  const tempReferenceLines = buckets.sec4dLines.filter((l) => TEMP_REFERENCE_RE.test(l));

  return {
    hasVietYStructure, ...buckets, metrics: extractSec1Metrics(buckets.sec1),
    tempReferenceLines, tempRows: parseTempRows(buckets.sec4dLines.filter((l) => !TEMP_REFERENCE_RE.test(l))), piRows: parsePiRows(buckets.sec4eLines), uncertainItems: buildUniqueUncertainItems(bodyLines),
  };
}
