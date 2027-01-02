// T131: điền Hành chính (I, II), Bệnh sử & Tiền sử (A.I–A.III), Cận lâm sàng (A.V.1, B.V.2),
// Mạch chẩn (B.IV.2), Tiền sử & Ưu tiên (B.V.3, B.V.4) và Biện chứng (B.VI) sang form BADT mới.

import { getParaSize, insertAfterPara, setParaRuns } from "./ooxml-edit.js";
import { run } from "./ooxml-xml.js";
import { section3LabBlock } from "./viet-y-appendix.js";
import { cleanFinalLine, cleanLines, isBlankLine, isPlaceholderText, textRuns, toParas } from "./viet-y-inline-fill.js";
import { fillAdminAndVisit, updateB6TemplatePara } from "./badt-admin.js";
import { pickVisitReason } from "./badt-visit-reason.js";

const PRIORITY_RE = /^(?:\(0\)\s*)?(?:BS\s*Việt[\s-]*Y\s*)?Ưu\s*tiên\s*cắt\s*nguy\s*cơ\s*[:=]\s*(.*)$/i;
const PULSE_PREFIX_RE = /^Định\s+danh\s+mạch\s+viết\s+tay\s*:\s*(.*)$/i;
// Bỏ cả nhãn ngắn (2b/ Đề nghị:, (b) Đề nghị:) lẫn tiêu đề đầy đủ "(b) Đề nghị / Quý BN quan tâm (...):" trước khi thêm "BN đề nghị: "
const SEC2B_HEAD_RE = /^(?:(?:\(b\)|2\s*\(b\)|2b\s*[./)]?)\s*)?(?:(?:BN\s+)?Đề\s+nghị(?:\s*\/\s*Quý\s+BN\s+quan\s+tâm|\s+của\s+(?:BN|bệnh\s+nhân))?|Ưu\s+tiên\s+của\s+(?:BN|bệnh\s+nhân)|Quý\s+BN\s+quan\s+tâm)(?:\s*\([^)]*\))?\s*[:=]\s*|^(?:\(b\)|2\s*\(b\)|2b\s*[./)]?)\s*[:=]\s*/i;
const AUTO_NO_LAB_RE = /^Chưa\s+đính\s+kèm\s+phiếu\s+xét\s+nghiệm(?:\s*\/\s*thẻ\s+máy\s+phân\s+tích)?\.?$/i;
// Khớp trọn câu Tổng quan do buildSection3Lines sinh ra; có chữ bác sĩ viết thêm thì giữ cả dòng
const AUTO_LAB_OVERVIEW_RE = /^Tổng\s+quan:\s*\d+\s+chỉ\s+số\s*\((?:0\s+bất\s+thường|\d+\s+bất\s+thường(?:\s*\((?:\d+\s+cao(?:,\s*\d+\s+thấp)?|\d+\s+thấp)\))?)(?:,\s*\d+\s+(?:sát\s+biên|không\s+so\s+được|bình\s+thường))*\)(?:\s*\|\s*Mức\s+lệch\s+cao\s+nhất:\s*-?\d+(?:[.,]\d+)?%)?;\s*xếp\s+nhóm\s+lệch\s+mạnh\s+nhất\s+lên\s+đầu\.?$/i;
const plain = (text, size, opts = {}) => run(text, { size, color: "000000", ...opts });

// Điền các mục chữ (1, 2a–2c, 3, 4f–4g, 5, 6) vào form BADT mới
export function fillBadtHistory(templateXml, data) {
  let xml = fillAdminAndVisit(templateXml, data);
  const { parsedDraft } = data;
  const sz = (id) => getParaSize(xml, id, 24);

  // A.I Lý do vào viện (chọn dòng lời bệnh nhân từ 2a + 2b đã bỏ nhãn mục trước "BN đề nghị:") & A.II Bệnh sử (phần 2a còn lại + 2c)
  const sec2a = cleanLines(parsedDraft.sec2a);
  const { reason, rest: sec2aRest } = pickVisitReason(sec2a);
  const sec2b = (parsedDraft.sec2b ?? [])
    .map((l) => cleanFinalLine(l).replace(SEC2B_HEAD_RE, "").trim())
    .filter((l) => !isBlankLine(l));
  const sec2c = cleanLines(parsedDraft.sec2c);
  const a1Lines = [
    ...(reason ? [reason] : []),
    ...(sec2b.length > 0 ? [`BN đề nghị: ${sec2b[0]}`, ...sec2b.slice(1)] : []),
  ];
  if (a1Lines.length > 0) {
    xml = setParaRuns(xml, "38393A1B", textRuns(a1Lines[0], sz("38393A1B")));
    if (a1Lines.length > 1) xml = insertAfterPara(xml, "38393A1B", toParas(a1Lines.slice(1), sz("38393A1B")));
  }
  const a2Lines = [...sec2aRest, ...sec2c];
  if (a2Lines.length > 0) xml = insertAfterPara(xml, "0676DC9A", toParas(a2Lines, 24));

  // Tách 4f–4g và mục 6: dòng "Ưu tiên cắt nguy cơ" sang B.V.4; dòng khác của 4f–4g vào A.III & B.V.3; dòng khác của mục 6 vào B.VI
  const historyLines = [];
  const priorityLines = [];
  for (const line of cleanLines(parsedDraft.sec4fg)) {
    const pm = line.match(PRIORITY_RE);
    if (pm) { if (!isPlaceholderText(pm[1])) priorityLines.push(pm[1].trim()); }
    else historyLines.push(line);
  }
  const b6Lines = [];
  for (const line of cleanLines(parsedDraft.sec6)) {
    const pm = line.match(PRIORITY_RE);
    if (pm) {
      if (!isPlaceholderText(pm[1]) && !priorityLines.includes(pm[1].trim())) priorityLines.push(pm[1].trim());
    } else {
      b6Lines.push(line);
    }
  }

  // A.III Tiền sử (272EA8A5 + dòng chấm 44089304) & B.V.3 Tiền sử bệnh án (72FD39C0)
  if (historyLines.length > 0) {
    const s3 = sz("272EA8A5");
    xml = setParaRuns(xml, "272EA8A5", plain("Mô tả (nếu có): ", s3, { bold: true }) + textRuns(historyLines[0], s3));
    if (historyLines.length > 1) {
      xml = setParaRuns(xml, "44089304", textRuns(historyLines[1], sz("44089304")));
      if (historyLines.length > 2) xml = insertAfterPara(xml, "44089304", toParas(historyLines.slice(2), sz("44089304")));
    }
    const sBv3 = sz("72FD39C0");
    xml = setParaRuns(xml, "72FD39C0", plain("3/ Tiền sử bệnh án", sBv3, { bold: true }) + plain(": ", sBv3) + textRuns(historyLines[0], sBv3));
    if (historyLines.length > 1) xml = insertAfterPara(xml, "72FD39C0", toParas(historyLines.slice(1), sBv3));
  }

  // B.V.4 Bệnh ưu tiên cần cắt nguy cơ & điều trị (779D69DE)
  if (priorityLines.length > 0) {
    const sBv4 = sz("779D69DE");
    xml = setParaRuns(xml, "779D69DE", plain("4/ Bệnh ưu tiên cần cắt nguy cơ & điều trị", sBv4, { bold: true }) + plain(": ", sBv4) + textRuns(priorityLines[0], sBv4));
    if (priorityLines.length > 1) xml = insertAfterPara(xml, "779D69DE", toParas(priorityLines.slice(1), sBv4));
  }

  // A.V.1 Xét nghiệm (0DD5EF0B): sec3Notes + dòng [Nguồn: xét nghiệm] khi chưa có bảng chỉ số (T126d); có chỉ số thì in bảng section3LabBlock
  const hasLabs = (data.rankedLabs?.length ?? 0) > 0;
  const sec3Raw = hasLabs ? parsedDraft.sec3Notes : [...(parsedDraft.sec3Notes ?? []), ...(parsedDraft.sec3LabLines ?? [])];
  const sec3Notes = cleanLines(sec3Raw).filter(
    (l) => !AUTO_NO_LAB_RE.test(l) && !(hasLabs && AUTO_LAB_OVERVIEW_RE.test(l))
  );
  const labFrag = toParas(sec3Notes, sz("0DD5EF0B")) + (hasLabs ? section3LabBlock(data) : "");
  if (labFrag) xml = insertAfterPara(xml, "0DD5EF0B", labFrag);

  // B.V.2 Kết quả CLS bất thường (7E03CDDB): một dòng chỉ gồm chỉ số có cờ cao/thấp do server tính
  const abnormals = (data.rankedLabs ?? []).filter((it) => it.flag === "high" || it.flag === "low");
  if (abnormals.length > 0) {
    const sBv2 = sz("7E03CDDB");
    const items = abnormals.map((it) => {
      const dir = it.flag === "high" ? "cao" : "thấp";
      const refPart = it.reference ? `; ${it.reference}` : "";
      const valUnit = it.unit ? `${it.value} ${it.unit}` : it.value;
      return `${it.name} ${valUnit} (${dir}${refPart})`;
    });
    xml = setParaRuns(xml, "7E03CDDB", plain("2/ Kết quả CLS bất thường", sBv2, { bold: true }) + plain(": ", sBv2) + textRuns(items.join("; "), sBv2));
  }

  // B.IV.2 Mạch chẩn (0FB99F1E)
  const pulseLines = cleanLines(parsedDraft.sec5).map((l) => {
    const m = l.match(PULSE_PREFIX_RE);
    return m && !/^(?:không\s+có|[—–-]+)\.?$/i.test(m[1].trim()) ? m[1].trim() : l;
  });
  if (pulseLines.length > 0) xml = insertAfterPara(xml, "0FB99F1E", toParas(pulseLines, sz("0FB99F1E")));

  // B.VI Biện chứng luận trị (4D98CB53)
  xml = updateB6TemplatePara(xml, data);
  if (b6Lines.length > 0) xml = insertAfterPara(xml, "4D98CB53", toParas(b6Lines, sz("4D98CB53")));
  return xml;
}

// T132 (chế độ draft): chỉ điền các ô cố định hành chính/giới/tuổi, bảng xét nghiệm, CLS bất thường và câu khung B.VI
export function fillBadtDraftMeta(templateXml, data) {
  let xml = fillAdminAndVisit(templateXml, data, { includeRest: false });
  if ((data.rankedLabs ?? []).length > 0) {
    xml = insertAfterPara(xml, "0DD5EF0B", section3LabBlock(data));
  }
  const abnormals = (data.rankedLabs ?? []).filter((it) => it.flag === "high" || it.flag === "low");
  if (abnormals.length > 0) {
    const sBv2 = getParaSize(xml, "7E03CDDB", 24);
    const items = abnormals.map((it) => {
      const dir = it.flag === "high" ? "cao" : "thấp";
      const refPart = it.reference ? `; ${it.reference}` : "";
      const valUnit = it.unit ? `${it.value} ${it.unit}` : it.value;
      return `${it.name} ${valUnit} (${dir}${refPart})`;
    });
    xml = setParaRuns(xml, "7E03CDDB", plain("2/ Kết quả CLS bất thường", sBv2, { bold: true }) + plain(": ", sBv2) + textRuns(items.join("; "), sBv2));
  }
  return updateB6TemplatePara(xml, data);
}
