// Bộ phân tích định dạng phiếu Bộ tứ chuẩn KCB Việt Y (Chuẩn I–IV và Mục 5 Tóm lược bệnh chứng).
// Luôn bỏ qua số tham chiếu (Tham chiếu / WHO / Ref / BT) và áp chốt chặn guard cho văn bản tự do.

// Từ khóa nhận diện phần tham chiếu chuẩn (tuyệt đối không lấy làm trị số đo)
const REF_KEYWORD_RE = /(?:^|[^\p{L}\p{N}])(?:tham\s*chiếu|who|ref|bt)(?=$|[^\p{L}\p{N}])/iu;
const PI_PAIR_RE = /PI\s*(?:Trái|T)\s*[:=]?\s*((?:\[[^\]\n]+\]|[^\s/|;]+))\s*[/|;]\s*(?:PI\s*)?(?:Phải|P)\s*[:=]?\s*((?:\[[^\]\n]+\]|[^\s|;]+))/iu;
const PR_PAIR_RE = /PR\s*(?:Trái|T)\s*[:=]?\s*((?:\[[^\]\n]+\]|[^\s/|;]+))\s*[/|;]\s*(?:PR\s*)?(?:Phải|P)\s*[:=]?\s*((?:\[[^\]\n]+\]|[^\s|;]+))/iu;

// Loại bỏ toàn bộ cụm ngoặc đơn chứa số tham chiếu để tránh lấy nhầm làm kết quả đo
export function stripReferenceParens(text) {
  return String(text ?? "").replace(/\([^)\n]*\)/g, (seg) => (REF_KEYWORD_RE.test(seg) ? "" : seg));
}

export function hasReferencePrefix(segment) {
  return REF_KEYWORD_RE.test(String(segment ?? ""));
}

// Chuyển chuỗi số thập phân (dấu phẩy hoặc chấm) sang Number hữu hạn; bỏ qua (trống) và thẻ [...]
export function parseDecimal(raw) {
  const s = String(raw ?? "").replace(/\(viết tay\)/gi, "").trim();
  if (!s || /^\(trống\)$/i.test(s) || /^\[/.test(s)) return null;
  const cleaned = s.replace(/\.+$/, "").replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

// Làm sạch ô dữ liệu đơn, trả "" nếu là (trống)
export function cleanCellText(raw) {
  const s = String(raw ?? "").replace(/\(viết tay\)/gi, "").trim().replace(/[.;,]+$/, "").trim();
  return !s || /^\(trống\)$/i.test(s) ? "" : s;
}

// Phân tích một ô PI (trả giá trị số, chuỗi hiển thị và cờ so chuẩn kinh)
export function parsePiSide(rawCell, min, max) {
  const text = cleanCellText(rawCell).split(/\s+/)[0] || "";
  if (!text) return { value: null, display: "", status: "empty" };
  const num = parseDecimal(text);
  if (num === null) return { value: null, display: /^\[/.test(text) ? text : "", status: "uncertain" };
  return { value: num, display: text.replace(/\.+$/, ""), status: num <= min ? "low" : num >= max ? "high" : "normal" };
}

// Đọc Chuẩn I theo từng dòng "- Tay trái: ... | Nhịp tim: ..." và "- Tay phải: ... | Nhịp tim: ..."
function parsePhieuVitals(maskedText) {
  let [bpLeft, bpRight, hrLeft, hrRight, spo2, inChuan1] = ["", "", "", "", "", false];
  for (const rawLine of stripReferenceParens(maskedText).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/Chuẩn\s*I\b|Huyết\s*áp\s*&?\s*Nhịp\s*tim/i.test(line)) { inChuan1 = true; continue; }
    if (/^\d+\.\s*Chuẩn\s*(?:II|III|IV)\b|^\d+\.\s*Tóm\s*lược/i.test(line)) { inChuan1 = false; continue; }

    const sideMatch = line.match(inChuan1
      ? /^(?:[-*•]\s*)?(?:Tay\s*)?(trái|phải|T|P)\s*[:=]\s*(.+)$/iu
      : /^(?:[-*•]\s*)?Tay\s*(trái|phải|T|P)\s*[:=]\s*(.+)$/iu);
    if (sideMatch) {
      const [isLeft, rest] = [/^t/i.test(sideMatch[1]), sideMatch[2]];
      const bpM = rest.match(/(\d{2,3}\s*\/\s*(?:\[\d{2,3}\?\]|\d{2,3}))/);
      if (bpM && !hasReferencePrefix(rest.slice(0, bpM.index))) {
        const bpVal = bpM[1].replace(/\s+/g, "");
        if (isLeft && !bpLeft) bpLeft = bpVal;
        if (!isLeft && !bpRight) bpRight = bpVal;
      }
      const hrM = rest.match(/(?:Nhịp\s*tim|Nhịp\s*mạch|Mạch|HR)\s*[:=]\s*(?:\(viết tay\)\s*)?(\d{2,3}|\[[^\]\n]+\?\])/i);
      if (hrM && !hasReferencePrefix(rest.slice(0, hrM.index))) {
        const hrVal = cleanCellText(hrM[1]);
        if (isLeft && !hrLeft) hrLeft = hrVal;
        if (!isLeft && !hrRight) hrRight = hrVal;
      }
    }
    if (!spo2) {
      const spo2M = line.match(/(?:SpO2|SpO₂)\s*[:=]?\s*(?:\(viết tay\)\s*)?(\d{2,3}(?:[.,]\d+)?)\s*%?/i);
      const num = spo2M && !hasReferencePrefix(line.slice(0, spo2M.index)) ? parseDecimal(spo2M[1]) : null;
      if (num !== null && num >= 50 && num <= 100) spo2 = `${spo2M[1]}%`;
    }
  }
  return { bpLeft, bpRight, hrLeft, hrRight, spo2 };
}

// Đọc Chuẩn II (pH và Glucose) sau khi bỏ ngoặc tham chiếu; giữ dấu chấm thập phân giữa hai chữ số
function parsePhieuPhAndGlucose(entries, guard) {
  const combinedClean = entries.map((e) => stripReferenceParens(e.text)).filter(Boolean).join("\n");
  const matchPh = (re) => {
    const val = cleanCellText(combinedClean.match(re)?.[1]);
    if (!val) return "";
    const num = parseDecimal(val);
    return num === null ? (/^\[/.test(val) ? val : "") : num >= 0 && num <= 14 ? val : "";
  };
  const phUrine = matchPh(/(?:pH\s*nước\s*tiểu|nước\s*tiểu\s*pH)\s*[:=|]?\s*(?:\(viết tay\)\s*)?(\d+(?:[.,]\d+)?|\(trống\)|\[[^\]\n]+\])/i);
  const phSaliva = matchPh(/(?:pH\s*nước\s*bọt|nước\s*bọt\s*pH)\s*[:=|]?\s*(?:\(viết tay\)\s*)?(\d+(?:[.,]\d+)?|\(trống\)|\[[^\]\n]+\])/i);

  const gluRe = /(?:Glucose\s*(?:huyết|máu)?|Đường\s*huyết)(?:[^.\n]|\.(?=\d))*/i;
  let glucose = null;
  for (const entry of entries) {
    const gluSeg = stripReferenceParens(entry.text).match(gluRe)?.[0] || "";
    if (!gluSeg) continue;
    const mDirect = gluSeg.match(/(?:Glucose\s*(?:huyết|máu)?|Đường\s*huyết)\s*[:=]?\s*(?:\(viết tay\)\s*)?(\d+(?:[.,]\d+)?)\s*(mmol\/[lL]|mg\/d[lL])?/i);
    const picked = mDirect?.[1] ? mDirect : gluSeg.match(/(\d+(?:[.,]\d+)?)\s*(mmol\/[lL]|mg\/d[lL])/i);
    if (!picked) continue;
    const ctxMatch = gluSeg.match(/\(([^)]+)\)/);
    const isPostprandial = /sau\s*ăn/i.test(gluSeg);
    const rawCtxCandidate = ctxMatch ? ctxMatch[1].trim() : isPostprandial ? "sau ăn" : /khi\s*đói|lúc\s*đói/i.test(gluSeg) ? "khi đói" : "";
    const rawCtx = hasReferencePrefix(rawCtxCandidate) ? "" : rawCtxCandidate;
    glucose = { value: picked[1], unit: picked[2] || "", context: guard(rawCtx, entry.source), isPostprandial };
    break;
  }
  return { phUrine, phSaliva, glucose };
}

// Đọc Chuẩn III dạng phiếu "Đầu: 36.4°C | Tay: 36.1°C | Bụng: 36.6°C | Chân: 35.9°C" (bỏ qua Bụng)
function parsePhieuThermals(maskedHandwriting, thermalZones, guard) {
  const cleanHw = stripReferenceParens(maskedHandwriting);
  const shortMatchers = {
    forehead: /(?:^|[|;\n,:•*-]\s*)(?:Nhiệt\s*(?:độ\s*)?)?Đầu\s*[:=]\s*(?:\(viết tay\)\s*)?(\d{2}(?:[.,]\d{1,2})?)\s*(?:°\s*C|độ\s*C|°C|°)(?:\s*\(([^)]+)\))?/iu,
    palm: /(?:^|[|;\n,:•*-]\s*)(?:Nhiệt\s*(?:độ\s*)?)?Tay\s*[:=]\s*(?:\(viết tay\)\s*)?(\d{2}(?:[.,]\d{1,2})?)\s*(?:°\s*C|độ\s*C|°C|°)(?:\s*\(([^)]+)\))?/iu,
    sole: /(?:^|[|;\n,:•*-]\s*)(?:Nhiệt\s*(?:độ\s*)?)?Chân\s*[:=]\s*(?:\(viết tay\)\s*)?(\d{2}(?:[.,]\d{1,2})?)\s*(?:°\s*C|độ\s*C|°C|°)(?:\s*\(([^)]+)\))?/iu,
  };
  const result = { forehead: null, palm: null, sole: null };
  for (const zone of thermalZones) {
    const m = cleanHw.match(shortMatchers[zone.key]);
    const value = m ? parseDecimal(m[1]) : null;
    if (value === null || value < 25 || value > 45) continue;
    const rawNote = (m[2] || "").trim();
    const note = /^viết tay$/i.test(rawNote) || hasReferencePrefix(rawNote) ? "" : guard(rawNote, "viết tay");
    result[zone.key] = { value, display: `${m[1]}°C`, status: value < zone.min ? "low" : value > zone.max ? "high" : "normal", note, ref: zone.ref };
  }
  return result;
}

// Đọc Chuẩn IV dạng phiếu gom dưới "- Tay:" / "- Chân:" với "* Kinh (Ngón): PI Trái x / Phải y | PR Trái a / Phải b"
function parsePhieuPiMeridians(maskedHandwriting, meridians, guard) {
  const foundMap = new Map();
  let activeGroup = "";
  for (const rawLine of stripReferenceParens(maskedHandwriting).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^\d+\.\s*/.test(line)) { activeGroup = ""; continue; }
    if (/^(?:[-*•]\s*)?Tay\s*:\s*$/iu.test(line)) { activeGroup = "Tay"; continue; }
    if (/^(?:[-*•]\s*)?Chân\s*:\s*$/iu.test(line)) { activeGroup = "Chân"; continue; }
    for (const m of meridians) {
      if ((activeGroup && m.group !== activeGroup) || foundMap.has(m.key)) continue;
      const hit = line.match(new RegExp(`^(?:[-*•]\\s*)?(?:\\(viết tay\\)\\s*)?(?:${m.pattern})(?:\\s*\\([^)\\n]{1,30}\\))?\\s*[:=]\\s*(.+)$`, "iu"));
      const piMatch = hit ? hit[1].match(PI_PAIR_RE) : null;
      if (!piMatch) continue;
      const prMatch = hit[1].match(PR_PAIR_RE);
      const waveMatch = hit[1].match(/(?:Sóng(?:\s*không\s*đều)?|Wave)\s*[:=]?\s*([^|;\n]+)/iu);
      const [left, right] = [parsePiSide(piMatch[1], m.min, m.max), parsePiSide(piMatch[2], m.min, m.max)];
      const [prLeft, prRight, irregularWave] = [prMatch?.[1], prMatch?.[2], waveMatch?.[1]].map((v) => guard(cleanCellText(v), "viết tay"));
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
      if (/^\d+\.\s*/.test(line)) { inSummary = false; continue; }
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

// Hàm tổng hợp gọi tất cả bộ phân tích phiếu Bộ tứ chuẩn KCB Việt Y
export function parseVietYPhieu({ maskedHandwriting = "", maskedDoctorNote = "", combinedText = "", entries = [], thermalZones = [], meridians = [], guard }) {
  return {
    vitals: parsePhieuVitals(combinedText),
    phGlucose: parsePhieuPhAndGlucose(entries, guard),
    thermals: parsePhieuThermals(maskedHandwriting, thermalZones, guard),
    piMeridians: parsePhieuPiMeridians(maskedHandwriting, meridians, guard),
    ...parsePhieuPulseAndPriority(maskedHandwriting, maskedDoctorNote, guard),
  };
}
