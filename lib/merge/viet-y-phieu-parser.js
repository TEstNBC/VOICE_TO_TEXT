// Bộ phân tích định dạng phiếu Bộ tứ chuẩn KCB Việt Y (Chuẩn I–IV và Mục 5 Tóm lược bệnh chứng).
// Luôn bỏ qua số tham chiếu/khoảng chuẩn qua viet-y-reference-guard và áp chốt chặn guard cho văn bản tự do.

import { parsePhieuGlucose } from "./viet-y-glucose-parser.js";
import { cleanPrValue, hasReferenceKeyword, matchSafeGroup, stripReferenceParens } from "./viet-y-reference-guard.js";
import { toThermal } from "./viet-y-thermal-value.js";
import { PI_PAIR_RE, PR_PAIR_RE, piValue } from "./viet-y-pi-pair.js";
import { cleanCellText, parseDecimal, parsePhieuVitals } from "./viet-y-vitals-reader.js";

export { cleanCellText, hasReferenceKeyword as hasReferencePrefix, parseDecimal, stripReferenceParens };

// Phân tích một ô PI (trả giá trị số, chuỗi hiển thị và cờ so chuẩn kinh)
export function parsePiSide(rawCell, min, max) {
  const text = cleanCellText(rawCell).split(/\s+/)[0] || "";
  if (!text) return { value: null, display: "", status: "empty" };
  const num = parseDecimal(text);
  if (num === null) return { value: null, display: /^\[/.test(text) ? text : "", status: "uncertain" };
  return { value: num, display: text.replace(/\.+$/, ""), status: num <= min ? "low" : num >= max ? "high" : "normal" };
}

// Đọc Chuẩn II (pH và Glucose) sau khi bỏ ngoặc tham chiếu; từ chối khoảng a - b và nhánh dự phòng sau từ khóa tham chiếu
function parsePhieuPhAndGlucose(entries, guard) {
  const combinedLines = entries.map((e) => stripReferenceParens(e.text)).filter(Boolean).join("\n").split(/\r?\n/);
  const matchPh = (re) => {
    for (const line of combinedLines) {
      const val = cleanCellText(matchSafeGroup(line, re));
      if (!val) continue;
      const num = parseDecimal(val);
      if (num === null) { if (/^\[/.test(val)) return val; continue; }
      if (num >= 0 && num <= 14) return val;
    }
    return "";
  };
  const phUrine = matchPh(/(?:pH\s*nước\s*tiểu|nước\s*tiểu\s*pH)\s*[:=|]?\s*(?:\(viết tay\)\s*)?(\d+(?:[.,]\d+)?|\(trống\)|\[[^\]\n]+\])/i);
  const phSaliva = matchPh(/(?:pH\s*nước\s*bọt|nước\s*bọt\s*pH)\s*[:=|]?\s*(?:\(viết tay\)\s*)?(\d+(?:[.,]\d+)?|\(trống\)|\[[^\]\n]+\])/i);

  return { phUrine, phSaliva, ...parsePhieuGlucose(entries, guard) };
}

// Đọc Chuẩn III dạng phiếu "Đầu: 36.4°C | Tay: 36.1°C | Bụng: 36.6°C | Chân: 35.9°C" (bỏ qua Bụng)
function parsePhieuThermals(maskedHandwriting, thermalZones, guard) {
  const cleanHw = stripReferenceParens(maskedHandwriting);
  const shortMatchers = {
    forehead: /(?:^|[|;\n,:•*-]\s*)(?:Nhiệt\s*(?:độ\s*)?)?Đầu\s*[:=]\s*(?:\(viết tay\)\s*)?(\[\d{2}(?:[.,]\d{1,2})?\?\]|\d{2}(?:[.,]\d{1,2})?(?=\s*(?:°|độ\s*C)))\s*(?:°\s*C|độ\s*C|°C|°)?(?:\s*\(([^)]+)\))?/iu,
    palm: /(?:^|[|;\n,:•*-]\s*)(?:Nhiệt\s*(?:độ\s*)?)?Tay\s*[:=]\s*(?:\(viết tay\)\s*)?(\[\d{2}(?:[.,]\d{1,2})?\?\]|\d{2}(?:[.,]\d{1,2})?(?=\s*(?:°|độ\s*C)))\s*(?:°\s*C|độ\s*C|°C|°)?(?:\s*\(([^)]+)\))?/iu,
    sole: /(?:^|[|;\n,:•*-]\s*)(?:Nhiệt\s*(?:độ\s*)?)?Chân\s*[:=]\s*(?:\(viết tay\)\s*)?(\[\d{2}(?:[.,]\d{1,2})?\?\]|\d{2}(?:[.,]\d{1,2})?(?=\s*(?:°|độ\s*C)))\s*(?:°\s*C|độ\s*C|°C|°)?(?:\s*\(([^)]+)\))?/iu,
  };
  const result = { forehead: null, palm: null, sole: null };
  for (const zone of thermalZones) {
    const m = cleanHw.match(shortMatchers[zone.key]);
    const item = m ? toThermal(m[1], zone) : null;
    if (!item) continue;
    const rawNote = (m[2] || "").trim();
    const note = /^viết tay$/i.test(rawNote) || hasReferenceKeyword(rawNote) ? "" : guard(rawNote, "viết tay");
    result[zone.key] = { ...item, note, ref: zone.ref };
  }
  return result;
}

// Đọc Chuẩn IV dạng phiếu gom dưới "- Tay:" / "- Chân:" với "* Kinh (Ngón): PI Trái x / Phải y | PR Trái a / Phải b"
function parsePhieuPiMeridians(maskedHandwriting, meridians, guard) {
  const foundMap = new Map();
  let activeGroup = "";
  // "(mục tiêu)" sau số PI / PR là số đích, không được bỏ như ngoặc ghi khoảng chuẩn
  for (const rawLine of stripReferenceParens(maskedHandwriting.replace(/\(\s*mục\s*tiêu\s*\)/giu, "(đích)")).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^\d+\.\s+\S/.test(line)) { activeGroup = ""; continue; }
    if (/^(?:[-*•]\s*)?Tay\s*:\s*$/iu.test(line)) { activeGroup = "Tay"; continue; }
    if (/^(?:[-*•]\s*)?Chân\s*:\s*$/iu.test(line)) { activeGroup = "Chân"; continue; }
    for (const m of meridians) {
      if ((activeGroup && m.group !== activeGroup) || foundMap.has(m.key)) continue;
      const hit = line.match(new RegExp(`^(?:[-*•]\\s*)?(?:\\(viết tay\\)\\s*)?(?:${m.pattern})(?:\\s*\\([^)\\n]{1,30}\\))?\\s*[:=]\\s*(.+)$`, "iu"));
      const piMatch = hit ? hit[1].match(PI_PAIR_RE) : null;
      if (!piMatch) continue;
      const prMatch = hit[1].match(PR_PAIR_RE);
      const waveMatch = hit[1].match(/(?:Sóng(?:\s*không\s*đều)?|Wave)\s*[:=]?\s*([^|;\n]+)/iu);
      const [left, right] = [parsePiSide(piValue(piMatch[1], piMatch[2]), m.min, m.max), parsePiSide(piValue(piMatch[3], piMatch[4]), m.min, m.max)];
      const [prLeft, prRight] = [cleanPrValue(piValue(prMatch?.[1], prMatch?.[2]), cleanCellText), cleanPrValue(piValue(prMatch?.[3], prMatch?.[4]), cleanCellText)].map((v) => guard(v, "viết tay"));
      const irregularWave = guard(cleanCellText(waveMatch?.[1]), "viết tay");
      if (left.display || right.display || prLeft || prRight || irregularWave) {
        foundMap.set(m.key, { ...m, left, right, prLeft, prRight, irregularWave });
      }
      break;
    }
  }
  return meridians.filter((m) => foundMap.has(m.key)).map((m) => foundMap.get(m.key));
}

// Đọc Mạch (hỗ trợ gạch đầu dòng "- Mạch:") và "Ưu tiên xử lý:" / "Ưu tiên cắt nguy cơ:"
function parsePhieuPulseAndPriority(maskedHandwriting, maskedDoctorNote, guard) {
  const pulseLines = [];
  const pulseLineRe = /^(?:[-*•]\s*)?(?:Biểu\s*đồ\s*)?(?:Định\s*danh\s*)?(?:Mạch(?:\s*lý)?|Bộ\s*mạch(?:\s*(Trái|Phải|T|P))?)\s*[:=]\s*(?:\(viết tay\)\s*)?([^\n.]+)/i;
  for (const rawLine of String(maskedHandwriting ?? "").split(/\r?\n/)) {
    const pm = rawLine.trim().match(pulseLineRe);
    const val = pm ? guard(cleanCellText(pm[2]), "viết tay") : "";
    const entry = val ? (pm[1] ? `${pm[1]}: ${val}` : val) : "";
    if (entry && !pulseLines.includes(entry)) pulseLines.push(entry);
  }
  const findPriority = (text, source) => {
    let inSummary = false;
    for (const rawLine of String(text ?? "").split(/\r?\n/)) {
      const line = rawLine.trim();
      if (/Tóm\s*lược\s*bệnh\s*chứng/i.test(line)) { inSummary = true; continue; }
      if (/^\d+\.\s+\S/.test(line)) { inSummary = false; continue; }
      const cutM = line.match(/^(?:[-*•]\s*)?(?:BS\s*Việt[\s-]*Y\s*)?[Ưư]u\s*tiên\s*cắt\s*nguy\s*cơ\s*[:=]\s*(?:\(viết tay\)\s*)?([^\n.]+)/i);
      const handleM = line.match(inSummary
        ? /^(?:[-*•]\s*)?[Ưư]u\s*tiên\s*xử\s*lý\s*[:=]\s*(?:\(viết tay\)\s*)?([^\n.]+)/i
        : /^(?:[-*•]\s*)?[Ưư]u\s*tiên\s*xử\s*lý\s*:\s*(?:\(viết tay\)\s*)?([^\n.]+)/i);
      const picked = cutM || handleM;
      if (picked) return { text: guard(cleanCellText(picked[1]), source), source };
    }
    return { text: "", source: "" };
  };
  const hwPriority = findPriority(maskedHandwriting, "viết tay");
  return { pulseSummary: pulseLines.join("; "), riskPriority: hwPriority.text ? hwPriority : findPriority(maskedDoctorNote, "bác sĩ") };
}

const isSpeechSource = (source) => String(source ?? "").normalize("NFC").trim().toLowerCase() === "ghi âm";

// Huyết áp chỉ đọc từ chữ viết tay và ghi chú bác sĩ, không đọc từ nguồn "ghi âm" (T136)
function resolveBpText(maskedHandwriting, maskedDoctorNote, combinedText, entries) {
  if (Array.isArray(entries) && entries.length > 0) {
    const nonSpeech = entries.filter((e) => !isSpeechSource(e?.source)).map((e) => e?.text).filter(Boolean);
    return nonSpeech.length > 0 ? nonSpeech.join("\n") : [maskedHandwriting, maskedDoctorNote].filter(Boolean).join("\n");
  }
  const written = [maskedHandwriting, maskedDoctorNote].filter(Boolean).join("\n");
  return written || combinedText;
}

// Hàm tổng hợp gọi tất cả bộ phân tích phiếu Bộ tứ chuẩn KCB Việt Y
export function parseVietYPhieu({ maskedHandwriting = "", maskedDoctorNote = "", combinedText = "", entries = [], thermalZones = [], meridians = [], guard }) {
  const allText = combinedText || (Array.isArray(entries) ? entries.map((e) => e?.text).filter(Boolean).join("\n") : "");
  const bpText = resolveBpText(maskedHandwriting, maskedDoctorNote, combinedText, entries);
  const vitalsAll = parsePhieuVitals(allText);
  const vitalsBp = bpText === allText ? vitalsAll : parsePhieuVitals(bpText);
  return {
    vitals: { ...vitalsAll, bpLeft: vitalsBp.bpLeft, bpRight: vitalsBp.bpRight },
    phGlucose: parsePhieuPhAndGlucose(entries, guard),
    thermals: parsePhieuThermals(maskedHandwriting, thermalZones, guard),
    piMeridians: parsePhieuPiMeridians(maskedHandwriting, meridians, guard),
    ...parsePhieuPulseAndPriority(maskedHandwriting, maskedDoctorNote, guard),
  };
}
