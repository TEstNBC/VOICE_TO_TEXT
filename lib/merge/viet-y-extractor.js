// Hàm thuần trích xuất dữ liệu lâm sàng theo khung Bộ tứ chuẩn Việt Y từ văn bản ĐÃ QUA maskResidualPii.
// Tuyệt đối không trích từ văn bản thô chưa che PII; trả về sinh trắc, 4a–4e, mạch lý, ưu tiên cắt nguy cơ và Phụ lục A.

import { extractUncertainOcrItems } from "../ocr/uncertain-markers.js";
import { maskHonorificNames } from "./honorific-name-mask.js";
import { extractExamDate } from "./viet-y-exam-date.js";
import { containsUnauthorisedDiagnosisOrRx, maskResidualPii } from "./pii-and-rx-guard.js";
import { splitLabeledReferences } from "./viet-y-labeled-reference.js";
import { toThermal } from "./viet-y-thermal-value.js";
import { combineReadings, mergeMeasured } from "./viet-y-measured-merge.js";
import { maskOldValues, restoreOldValues } from "./viet-y-old-metric.js";
import { cleanCellText, parseDecimal, parsePiSide, parseVietYPhieu } from "./viet-y-phieu-parser.js";
import { stripReferenceParens } from "./viet-y-reference-guard.js";
import { asWritten, unifyReferenceWord } from "./viet-y-reference-word.js";
import { extractSpokenVitals } from "./viet-y-spoken-vitals.js";
import { extractVitals4a } from "./viet-y-vitals-reader.js";

const GUARD_REDACTED = "[đã lọc nội dung chưa xác nhận từ nguồn khám]";

// Kiểm tra chốt chặn chẩn đoán/kê đơn trái phép cho chuỗi tự do trích từ nguồn khám (trừ mệnh đề nguyên văn của bác sĩ)
function guardSnippet(text, source, ctx) {
  if (!text) return "";
  return containsUnauthorisedDiagnosisOrRx(text, { validSources: source ? [source] : [], doctorNote: ctx.doctorNote, rawCombinedInput: ctx.combined })
    ? GUARD_REDACTED
    : text;
}

export const VIET_Y_THERMAL_ZONES = [
  { key: "forehead", label: "Trán", ref: "36,50–36,90°C", min: 36.5, max: 36.9, re: /(?:Nhiệt\s*(?:độ\s*)?trán|Trán)\s*(?:[:=|]\s*)?(?:\(viết tay\)\s*)?(\[\d{2}(?:[.,]\d{1,2})?\?\]|\d{2}(?:[.,]\d{1,2})?)\s*(?:°\s*C|độ\s*C|°C|°)?(?:\s*\(([^)]+)\))?/i },
  { key: "palm", label: "Lòng bàn tay", ref: "36,00–36,40°C", min: 36.0, max: 36.4, re: /(?:Nhiệt\s*(?:độ\s*)?)?(?:Lòng\s*bàn\s*tay|Bàn\s*tay)\s*(?:T|P|Trái|Phải)?\s*(?:[:=|]\s*)?(?:\(viết tay\)\s*)?(\[\d{2}(?:[.,]\d{1,2})?\?\]|\d{2}(?:[.,]\d{1,2})?)\s*(?:°\s*C|độ\s*C|°C|°)?(?:\s*\(([^)]+)\))?/i },
  { key: "sole", label: "Lòng bàn chân", ref: "35,70–36,00°C", min: 35.7, max: 36.0, re: /(?:Nhiệt\s*(?:độ\s*)?)?(?:Lòng\s*bàn\s*chân|Bàn\s*chân)\s*(?:T|P|Trái|Phải)?\s*(?:[:=|]\s*)?(?:\(viết tay\)\s*)?(\[\d{2}(?:[.,]\d{1,2})?\?\]|\d{2}(?:[.,]\d{1,2})?)\s*(?:°\s*C|độ\s*C|°C|°)?(?:\s*\(([^)]+)\))?/i },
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
  const bmi = heightM !== null && weightKg !== null ? (weightKg / (heightM * heightM)).toFixed(1).replace(".", ",") : "";
  return { birthYear, heightM, heightDisplay, weightKg, weightDisplay, bmi };
}

// Trích xuất Chuẩn III: Nhiệt lưu 3 vùng (Trán, Lòng bàn tay, Lòng bàn chân) và đánh giá ngoài chuẩn
function extractThermals4d(maskedHandwriting, ctx) {
  const cleanHw = stripReferenceParens(maskedHandwriting);
  const result = { forehead: null, palm: null, sole: null };
  for (const zone of VIET_Y_THERMAL_ZONES) {
    const m = cleanHw.match(zone.re);
    if (!m) continue;
    const item = toThermal(m[1], zone);
    if (!item) continue;
    const rawNote = (m[2] || "").trim();
    const note = /^viết tay$/i.test(rawNote) ? "" : guardSnippet(rawNote, "viết tay", ctx);
    result[zone.key] = { ...item, note, ref: zone.ref };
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

// Đọc 4a–4d từ một bộ ba nguồn [viết tay, ghi âm, bác sĩ]
function readMeasured(texts, ctx) {
  const [handwriting, , doctorNote] = texts;
  const combinedText = texts.filter(Boolean).join("\n");
  // Huyết áp chỉ đọc từ viết tay + ghi chú bác sĩ; nhịp tim và SpO2 vẫn đọc cả từ lời nói (T136)
  const writtenText = [handwriting, doctorNote].filter(Boolean).join("\n");
  // Ưu tiên kết quả từ parser phiếu Bộ tứ chuẩn mới; rơi về cách đọc cũ khi parser chưa tìm thấy
  const phieu = parseVietYPhieu({
    maskedHandwriting: handwriting, maskedDoctorNote: doctorNote, combinedText,
    entries: ctx.entries.map((entry, i) => ({ source: entry.source, text: texts[i] })),
    thermalZones: VIET_Y_THERMAL_ZONES, meridians: VIET_Y_PI_MERIDIANS,
    guard: (text, source) => guardSnippet(text, source, ctx),
  });
  const vitalsAll = extractVitals4a(combinedText);
  const vitalsBp = writtenText === combinedText ? vitalsAll : extractVitals4a(writtenText);
  const oldVitals = { ...vitalsAll, bpLeft: vitalsBp.bpLeft, bpRight: vitalsBp.bpRight, bpGeneral: vitalsBp.bpGeneral };
  return { phieu, values: combineReadings(phieu, oldVitals, extractThermals4d(handwriting, ctx)) };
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

  const original = [maskedHandwriting, maskedSpeech, maskedDoctorNote];
  // Đọc số trên bản đã đổi "tham khảo" thành "tham chiếu" và che số đích / số cũ; câu chữ tự do vẫn lấy từ nguyên văn
  const unified = original.map(unifyReferenceWord);
  const olds = [];
  const readable = unified.map((text) => maskOldValues(text, olds));
  const { phieu, values } = readMeasured(readable, ctx);
  const wording = readable.every((text, i) => text === original[i]) ? phieu : readMeasured(original, ctx).phieu;

  // Có số "(tham chiếu)" mới đọc thêm hai bản để loại ô lấy từ số tham chiếu (không có thì giữ đúng như cũ)
  const split = readable.map(splitLabeledReferences);
  const measured = split.some((item) => item.changed)
    ? mergeMeasured(values, readMeasured(split.map((item) => item.altered), ctx).values, readMeasured(split.map((item) => item.dropped), ctx).values)
    : values;

  // Chữ lấy từ bản đã đổi từ (sóng, ghi chú nhiệt) trả về đúng nguyên văn
  const source = combinedText.normalize("NFC");
  const piRows = phieu.piMeridians.length > 0 ? phieu.piMeridians : extractPiMeridians4e(readable[0], ctx);
  const piMeridians = piRows.map((row) => ({ ...row, prLeft: asWritten(row.prLeft, source), prRight: asWritten(row.prRight, source), irregularWave: asWritten(row.irregularWave, source) }));
  const thermals = Object.fromEntries(Object.entries(measured.thermals).map(([zone, item]) => [zone, item && { ...item, note: asWritten(item.note, source) }]));

  const risk = wording.riskPriority.text ? wording.riskPriority : { text: riskText, source: riskSource };

  return restoreOldValues({
    maskedSpeech, maskedHandwriting, maskedDoctorNote, biometrics: extractBiometrics(combinedText),
    examDate: extractExamDate(original),
    references: unified.flatMap((text) => splitLabeledReferences(text).references),
    boTuChuan: {
      ...measured,
      bpGeneral: measured.bpLeft || measured.bpRight ? "" : measured.bpGeneral,
      hrGeneral: measured.hrLeft || measured.hrRight ? "" : measured.hrGeneral,
      thermals,
      piMeridians,
    },
    bnConcern,
    // Đề xuất số đo nghe được từ lời nói (chưa vào bệnh án; bác sĩ bấm xác nhận mới ghi); dùng bản đã che số cũ ("lần trước trán 37,5")
    spokenVitals: extractSpokenVitals(readable[1]),
    // Che tên người sau từ xưng hô trong hai câu tự do này
    pulseSummary: maskHonorificNames(wording.pulseSummary || pulseLines.join("; ")),
    riskPriority: { ...risk, text: maskHonorificNames(risk.text) },
    uncertainItems: extractUncertainOcrItems(maskedHandwriting),
  }, olds);
}