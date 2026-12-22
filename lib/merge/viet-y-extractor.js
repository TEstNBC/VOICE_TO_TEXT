// Hàm thuần trích xuất dữ liệu lâm sàng theo khung Bộ tứ chuẩn Việt Y từ văn bản ĐÃ QUA maskResidualPii.
// Tuyệt đối không trích từ văn bản thô chưa che PII; trả về sinh trắc, 4a–4e, mạch lý, ưu tiên cắt nguy cơ và Phụ lục A.

import { extractUncertainOcrItems } from "../ocr/uncertain-markers.js";
import { containsUnauthorisedDiagnosisOrRx, maskResidualPii } from "./pii-and-rx-guard.js";
import { cleanCellText, hasReferencePrefix, parseDecimal, parsePiSide, parseVietYPhieu, stripReferenceParens } from "./viet-y-phieu-parser.js";

const GUARD_REDACTED = "[đã lọc nội dung chưa xác nhận từ nguồn khám]";

// Kiểm tra chốt chặn chẩn đoán/kê đơn trái phép cho chuỗi tự do trích từ nguồn khám (trừ mệnh đề nguyên văn của bác sĩ)
function guardSnippet(text, source, ctx) {
  if (!text) return "";
  return containsUnauthorisedDiagnosisOrRx(text, { validSources: source ? [source] : [], doctorNote: ctx.doctorNote, rawCombinedInput: ctx.combined })
    ? GUARD_REDACTED
    : text;
}

export const VIET_Y_THERMAL_ZONES = [
  { key: "forehead", label: "Trán", ref: "36,50–36,90°C", min: 36.5, max: 36.9, re: /(?:Nhiệt\s*(?:độ\s*)?trán|Trán)\s*(?:[:=|]\s*)?(?:\(viết tay\)\s*)?(\d{2}(?:[.,]\d{1,2})?)\s*(?:°\s*C|độ\s*C|°C|°)?(?:\s*\(([^)]+)\))?/i },
  { key: "palm", label: "Lòng bàn tay", ref: "36,00–36,40°C", min: 36.0, max: 36.4, re: /(?:Nhiệt\s*(?:độ\s*)?)?(?:Lòng\s*bàn\s*tay|Bàn\s*tay)\s*(?:T|P|Trái|Phải)?\s*(?:[:=|]\s*)?(?:\(viết tay\)\s*)?(\d{2}(?:[.,]\d{1,2})?)\s*(?:°\s*C|độ\s*C|°C|°)?(?:\s*\(([^)]+)\))?/i },
  { key: "sole", label: "Lòng bàn chân", ref: "35,70–36,00°C", min: 35.7, max: 36.0, re: /(?:Nhiệt\s*(?:độ\s*)?)?(?:Lòng\s*bàn\s*chân|Bàn\s*chân)\s*(?:T|P|Trái|Phải)?\s*(?:[:=|]\s*)?(?:\(viết tay\)\s*)?(\d{2}(?:[.,]\d{1,2})?)\s*(?:°\s*C|độ\s*C|°C|°)?(?:\s*\(([^)]+)\))?/i },
];

export const VIET_Y_PI_MERIDIANS = [
  { key: "phoi", name: "Phổi", group: "Tay", min: 3.5, max: 9.0, ref: ">3,5–<9", pattern: "Phổi|Phế" },
  { key: "tamBao", name: "Tâm bào", group: "Tay", min: 3.5, max: 9.0, ref: ">3,5–<9", pattern: "Tâm\\s*bào" },
  { key: "daiTrang", name: "Đại tràng", group: "Tay", min: 3.5, max: 9.0, ref: ">3,5–<9", pattern: "Đ\\.?\\s*tràng|Đại\\s*tràng|Đại\\s*trường" },
  { key: "coTim", name: "Cơ tim", group: "Tay", min: 3.5, max: 9.0, ref: ">3,5–<9", pattern: "Cơ\\s*tim|(?<!\\p{L})Tâm(?!\\s*bào)" },
  { key: "canTy", name: "Can tỳ", group: "Chân", min: 2.5, max: 7.0, ref: ">2,5–<7", pattern: "Can\\s*[-–]?\\s*tỳ|Can\\s*tì" },
  { key: "daDay", name: "Dạ dày", group: "Chân", min: 2.5, max: 7.0, ref: ">2,5–<7", pattern: "Dạ\\s*dày" },
  { key: "than", name: "Thận", group: "Chân", min: 2.5, max: 7.0, ref: ">2,5–<7", pattern: "Thận" },
  { key: "mat", name: "Mật", group: "Chân", min: 2.5, max: 7.0, ref: ">2,5–<7", pattern: "Mật|Đởm" },
];

// Trích xuất sinh trắc (năm sinh, chiều cao, cân nặng, BMI) từ văn bản đã che PII
export function extractBiometrics(maskedText) {
  const birthYear = maskedText.match(/(?:năm\s*sinh|sinh\s*năm|ns|sn)\s*[:=]?\s*(19\d{2}|20[0-2]\d)\b/i)?.[1] || "";

  let heightM = null;
  const mCompact = maskedText.match(/\b([12])m(\d{1,2})\b/i);
  const mLabeled = maskedText.match(/(?:chiều\s*cao|cao)\s*[:=]?\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*(m|cm|mét)\b/i);
  const mCm = maskedText.match(/\b(\d{2,3}(?:[.,]\d+)?)\s*cm\b/i);
  const mDecimal = maskedText.match(/\b([12][.,]\d{1,2})\s*m\b/i);
  if (mCompact) heightM = Number(`${mCompact[1]}.${mCompact[2].padEnd(2, "0")}`);
  else if (mLabeled) { const v = parseDecimal(mLabeled[1]); if (v !== null) heightM = mLabeled[2].toLowerCase() === "cm" ? v / 100 : v; }
  else if (mCm) { const v = parseDecimal(mCm[1]); if (v !== null) heightM = v / 100; }
  else if (mDecimal) heightM = parseDecimal(mDecimal[1]);
  if (heightM === null || heightM < 1.0 || heightM > 2.3) heightM = null;

  const wMatch =
    maskedText.match(/(?:cân\s*nặng|thể\s*trọng|nặng|cn)\s*[:=]?\s*(\d{2,3}(?:[.,]\d{1,2})?)\s*kg\b/i) ||
    maskedText.match(/\b(\d{2,3}(?:[.,]\d{1,2})?)\s*kg\b/i);
  let weightKg = wMatch ? parseDecimal(wMatch[1]) : null;
  if (weightKg === null || weightKg < 15 || weightKg > 250) weightKg = null;

  const heightDisplay = heightM !== null ? `${heightM.toFixed(2).replace(".", ",")} m` : "";
  const weightDisplay = weightKg !== null ? `${String(weightKg).replace(".", ",")} kg` : "";
  const bmi = heightM !== null && weightKg !== null ? (weightKg / (heightM * heightM)).toFixed(1) : "";
  return { birthYear, heightM, heightDisplay, weightKg, weightDisplay, bmi };
}

// Trích xuất Chuẩn I: Áp huyết T/P hoặc chung, Nhịp tim T/P hoặc chung, SpO2 (bỏ qua số tham chiếu)
function extractVitals4a(maskedText) {
  const cleanText = stripReferenceParens(maskedText);
  const bpLeft = (cleanText.match(/(?:Áp\s*huyết|Huyết\s*áp|HA)[^.\n;]{0,60}?\b(?:Tay\s*)?(?:T|Trái)\s*[:=]\s*(?:\(viết tay\)\s*)?(\d{2,3}\s*\/\s*(?:\[\d{2,3}\?\]|\d{2,3}))/i)?.[1] || "").replace(/\s+/g, "");
  const bpRight = (
    cleanText.match(/(?:Áp\s*huyết|Huyết\s*áp|HA)[^.\n;]{0,90}?\b(?:Tay\s*)?(?:P|Phải)\s*[:=]\s*(?:\(viết tay\)\s*)?(\d{2,3}\s*\/\s*(?:\[\d{2,3}\?\]|\d{2,3}))/i)?.[1] ||
    cleanText.match(/\bHA\s*(?:Tay\s*)?(?:P|Phải)\s*[:=]\s*(?:\(viết tay\)\s*)?(\d{2,3}\s*\/\s*(?:\[\d{2,3}\?\]|\d{2,3}))/i)?.[1] || ""
  ).replace(/\s+/g, "");
  const bpGenM = !bpLeft && !bpRight ? cleanText.match(/(?:Áp\s*huyết|Huyết\s*áp|HA)\b([^.\n;]{0,40}?)(\d{2,3}\/\d{2,3})/i) : null;
  const bpGeneral = bpGenM && !hasReferencePrefix(bpGenM[1]) ? bpGenM[2] : "";
  const hrLeft = cleanCellText(cleanText.match(/(?:Nhịp\s*tim|Nhịp\s*mạch|HR)[^.\n;]{0,50}?\b(?:Tay\s*)?(?:T|Trái)\s*[:=]\s*(?:\(viết tay\)\s*)?(\d{2,3}|\[[^\]\n]+\?\])/i)?.[1]);
  const hrRight = cleanCellText(cleanText.match(/(?:Nhịp\s*tim|Nhịp\s*mạch|HR)[^.\n;]{0,70}?\b(?:Tay\s*)?(?:P|Phải)\s*[:=]\s*(?:\(viết tay\)\s*)?(\d{2,3}|\[[^\]\n]+\?\])/i)?.[1]);
  const hrGeneral = !hrLeft && !hrRight ? cleanCellText(cleanText.match(/(?:Nhịp\s*tim|Nhịp\s*mạch|HR)\s*[:=]?\s*(?:\(viết tay\)\s*)?(\d{2,3}|\[[^\]\n]+\?\])/i)?.[1]) : "";
  const spo2Raw = cleanText.match(/(?:SpO2|SpO₂)\s*[:=]?\s*(?:\(viết tay\)\s*)?(\d{2,3}(?:[.,]\d+)?)\s*%?/i)?.[1] || "";
  const spo2Num = parseDecimal(spo2Raw);
  const spo2 = spo2Num !== null && spo2Num >= 50 && spo2Num <= 100 ? `${spo2Raw}%` : "";
  return { bpLeft, bpRight, bpGeneral, hrLeft, hrRight, hrGeneral, spo2 };
}

// Trích xuất Chuẩn III: Nhiệt lưu 3 vùng (Trán, Lòng bàn tay, Lòng bàn chân) và đánh giá ngoài chuẩn
function extractThermals4d(maskedHandwriting, ctx) {
  const cleanHw = stripReferenceParens(maskedHandwriting);
  const result = { forehead: null, palm: null, sole: null };
  for (const zone of VIET_Y_THERMAL_ZONES) {
    const m = cleanHw.match(zone.re);
    if (!m) continue;
    const value = parseDecimal(m[1]);
    if (value === null || value < 25 || value > 45) continue;
    const rawNote = (m[2] || "").trim();
    const note = /^viết tay$/i.test(rawNote) ? "" : guardSnippet(rawNote, "viết tay", ctx);
    result[zone.key] = { value, display: `${m[1]}°C`, status: value < zone.min ? "low" : value > zone.max ? "high" : "normal", note, ref: zone.ref };
  }
  return result;
}

// Trích xuất Chuẩn IV: Bảng PI 8 kinh từ định dạng T:/P: hoặc bảng cột "|" (hỗ trợ cả chú thích ngón tay/chân trong ngoặc)
function extractPiMeridians4e(maskedHandwriting, ctx) {
  const found = [];
  for (const m of VIET_Y_PI_MERIDIANS) {
    const inlineRe = new RegExp(`(?:^|[;\\n,.]|\\bPI\\b)\\s*(?:${m.pattern})\\s*(?:\\([^)\\n]{1,24}\\)\\s*)?(?:T|Trái)\\s*[:=]\\s*([^|;\\n]+?)(?:\\s*\\|\\s*|\\s*,\\s*|\\s+)(?:P|Phải)\\s*[:=]\\s*([^;\\n]+)`, "iu");
    const pipeRe = new RegExp(`(?:^|\\n)\\s*(?:[-*•]\\s*)?(?:\\(viết tay\\)\\s*)?(?:${m.pattern})(?:\\s*\\([^)\\n]{1,24}\\))?\\s*\\|\\s*([^|\\n]+)\\s*\\|\\s*([^|\\n]+)(?:\\s*\\|\\s*([^|\\n]*))?(?:\\s*\\|\\s*([^|\\n]*))?(?:\\s*\\|\\s*([^|\\n]*))?`, "iu");
    const match = maskedHandwriting.match(inlineRe) || maskedHandwriting.match(pipeRe);
    if (!match) continue;
    const left = parsePiSide(match[1], m.min, m.max);
    const right = parsePiSide(match[2], m.min, m.max);
    const [prLeft, prRight, irregularWave] = [match[3], match[4], match[5]].map((v) => guardSnippet(cleanCellText(v), "viết tay", ctx));
    if (!left.display && !right.display && !prLeft && !prRight && !irregularWave) continue;
    found.push({ ...m, left, right, prLeft, prRight, irregularWave });
  }
  return found;
}

// Trích xuất tổng thể thông tin Bộ tứ chuẩn Việt Y sau khi đã chạy maskResidualPii và hậu kiểm chẩn đoán/kê đơn
export function extractVietYClinicalData({ speechText = "", handwritingText = "", doctorNote = "" } = {}) {
  const [maskedSpeech, maskedHandwriting, maskedDoctorNote] = [maskResidualPii(speechText), maskResidualPii(handwritingText), maskResidualPii(doctorNote)];
  const combinedText = [maskedHandwriting, maskedSpeech, maskedDoctorNote].filter(Boolean).join("\n");
  const ctx = { doctorNote: maskedDoctorNote, combined: combinedText, entries: [{ source: "viết tay", text: maskedHandwriting }, { source: "ghi âm", text: maskedSpeech }, { source: "bác sĩ", text: maskedDoctorNote }] };

  const pulseLines = [];
  const pulseRe = /(?:^|[.\n;])\s*(?:Biểu\s*đồ\s*)?(?:Định\s*danh\s*)?(?:Mạch(?:\s*lý)?|Bộ\s*mạch(?:\s*(Trái|Phải|T|P))?)\s*[:=]\s*(?:\(viết tay\)\s*)?([^\n.]+)/gi;
  for (const pm of maskedHandwriting.matchAll(pulseRe)) {
    const val = guardSnippet(cleanCellText(pm[2]), "viết tay", ctx);
    const entry = val ? (pm[1] ? `${pm[1]}: ${val}` : val) : "";
    if (entry && !pulseLines.includes(entry)) pulseLines.push(entry);
  }
  const concernRe = /(?:Quý\s*BN\s*quan\s*tâm|BN\s*quan\s*tâm|Đề\s*nghị\s*(?:của\s*)?BN)\s*[:=]\s*(?:\(viết tay\)\s*)?([^\n.]+)/i;
  const concernEntry = ctx.entries.find((e) => concernRe.test(e.text));
  const bnConcern = concernEntry ? guardSnippet(cleanCellText(concernEntry.text.match(concernRe)?.[1]), concernEntry.source, ctx) : "";
  const riskMatchHw = maskedHandwriting.match(/(?:BS\s*Việt[\s-]*Y\s*)?[Ưư]u\s*tiên\s*cắt\s*nguy\s*cơ\s*[:=]\s*(?:\(viết tay\)\s*)?([^\n.]+)/i);
  const riskMatchDoc = !riskMatchHw ? maskedDoctorNote.match(/[Ưư]u\s*tiên\s*cắt\s*nguy\s*cơ\s*[:=]\s*([^\n.]+)/i) : null;
  const riskSource = riskMatchHw ? "viết tay" : riskMatchDoc ? "bác sĩ" : "";
  const riskText = riskSource ? guardSnippet(cleanCellText((riskMatchHw || riskMatchDoc)?.[1]), riskSource, ctx) : "";

  // Ưu tiên kết quả từ parser phiếu Bộ tứ chuẩn mới; rơi về cách đọc cũ khi parser chưa tìm thấy
  const phieu = parseVietYPhieu({
    maskedHandwriting, maskedDoctorNote, combinedText, entries: ctx.entries,
    thermalZones: VIET_Y_THERMAL_ZONES, meridians: VIET_Y_PI_MERIDIANS,
    guard: (text, source) => guardSnippet(text, source, ctx),
  });
  const oldVitals = extractVitals4a(combinedText);
  const oldThermals = extractThermals4d(maskedHandwriting, ctx);
  const [bpLeft, bpRight] = [phieu.vitals.bpLeft || oldVitals.bpLeft, phieu.vitals.bpRight || oldVitals.bpRight];
  const [hrLeft, hrRight] = [phieu.vitals.hrLeft || oldVitals.hrLeft, phieu.vitals.hrRight || oldVitals.hrRight];

  return {
    maskedSpeech, maskedHandwriting, maskedDoctorNote, biometrics: extractBiometrics(combinedText),
    boTuChuan: {
      bpLeft, bpRight, bpGeneral: bpLeft || bpRight ? "" : oldVitals.bpGeneral,
      hrLeft, hrRight, hrGeneral: hrLeft || hrRight ? "" : oldVitals.hrGeneral,
      spo2: phieu.vitals.spo2 || oldVitals.spo2,
      ...phieu.phGlucose,
      thermals: {
        forehead: phieu.thermals.forehead || oldThermals.forehead,
        palm: phieu.thermals.palm || oldThermals.palm,
        sole: phieu.thermals.sole || oldThermals.sole,
      },
      piMeridians: phieu.piMeridians.length > 0 ? phieu.piMeridians : extractPiMeridians4e(maskedHandwriting, ctx),
    },
    bnConcern,
    pulseSummary: phieu.pulseSummary || pulseLines.join("; "),
    riskPriority: phieu.riskPriority.text ? phieu.riskPriority : { text: riskText, source: riskSource },
    uncertainItems: extractUncertainOcrItems(maskedHandwriting),
  };
}