// Dựng XML cho bảng chỉ số xét nghiệm (Top 10 ở Mục 3), khung xác nhận bác sĩ, Phụ lục A (chữ chưa chắc) và Phụ lục B (toàn bộ chỉ số).

import { splitLabSystemAndName } from "../labs/lab-priority.js";
import { WORD_EXPORT_DISCLAIMER } from "./constants.js";
import { DRAFT_COLORS, para, run, simpleTable, titleLine } from "./ooxml-xml.js";

const LAB_WIDTHS = [400, 1700, 1100, 900, 500, 400];

function flagStyle(flag) {
  if (flag === "high") return { fill: DRAFT_COLORS.alertFill, color: "9B1C1C", bold: true };
  if (flag === "low") return { fill: DRAFT_COLORS.lowFill, color: "1E40AF", bold: true };
  return { fill: "", color: "26866F", bold: false };
}

// Bảng 6 cột: # | Hệ thống · Chỉ số | Tham chiếu | Kết quả | Hướng | Lệch
export function labTable(items) {
  const head = ["#", "Hệ thống · Chỉ số", "Khoảng tham chiếu", "Kết quả", "Hướng", "Lệch"].map((text) => ({ text }));
  const rows = items.map((lab, idx) => {
    const { systemLabel, metricName } = splitLabSystemAndName(lab.name);
    const st = flagStyle(lab.flag);
    const dev = Number.isFinite(lab.deviationPercent) ? `${lab.deviationPercent}%` : lab.isBorderline ? "Sát biên" : "—";
    return [
      { text: String(idx + 1), jc: "center" },
      { text: systemLabel ? `${systemLabel} · ${metricName}` : metricName },
      { text: lab.reference || "—" },
      { text: lab.unit ? `${lab.value} ${lab.unit}` : lab.value, bold: true },
      { text: lab.flagLabel, fill: st.fill, color: st.color, bold: st.bold },
      { text: dev, fill: st.fill, color: st.color, jc: "right" },
    ];
  });
  return simpleTable(LAB_WIDTHS, head, rows);
}

// Mục 3: dòng tóm tắt + Top 10 chỉ số lệch mạnh nhất (toàn bộ xem Phụ lục B)
export function section3LabBlock(data) {
  const { rankedLabs, labCounts: c } = data;
  if (rankedLabs.length === 0) return para(run("Không đính kèm phiếu xét nghiệm trong phiên này.", { italic: true, size: 20, color: DRAFT_COLORS.muted }));
  const parts = [`Tổng ${c.total} chỉ số`];
  if (c.highCount > 0) parts.push(`${c.highCount} Cao`);
  if (c.lowCount > 0) parts.push(`${c.lowCount} Thấp`);
  if (c.borderlineCount > 0) parts.push(`${c.borderlineCount} sát biên`);
  if (c.normalHiddenCount > 0) parts.push(`${c.normalHiddenCount} bình thường`);
  if (c.unknownCount > 0) parts.push(`${c.unknownCount} chưa đối chiếu`);
  const top = rankedLabs.slice(0, 10);
  const more = rankedLabs.length > 10 ? para(run(`Đang hiển thị Top 10/${rankedLabs.length} chỉ số lệch mạnh nhất; toàn bộ chỉ số xem tại PHỤ LỤC B.`, { italic: true, size: 18, color: DRAFT_COLORS.muted })) : "";
  return para(run(`Tóm tắt xét nghiệm: ${parts.join(" · ")}. Top ${top.length} chỉ số ưu tiên chú ý:`, { bold: true, size: 20 }), { before: 60 }) + labTable(top) + more;
}

function appendixA(items) {
  if (!items?.length) return para(run("Không ghi nhận cụm chữ viết tay đánh dấu chưa chắc chắn trong bản nháp.", { italic: true, size: 20, color: DRAFT_COLORS.muted }));
  const head = ["STT", "Ngữ cảnh / Vị trí dòng", "Cụm cần BS rà soát"].map((text) => ({ text }));
  const rows = items.map((it, i) => [{ text: String(i + 1), jc: "center" }, { text: it.contextLabel || `Dòng ${it.lineNumber}` }, { text: it.marker, markers: true }]);
  return simpleTable([500, 2700, 1800], head, rows);
}

function appendixB(rankedLabs) {
  if (rankedLabs.length === 0) return para(run("Không đính kèm phiếu xét nghiệm trong phiên này.", { italic: true, size: 20, color: DRAFT_COLORS.muted }));
  const note = para(run(`Danh sách đầy đủ ${rankedLabs.length} chỉ số đã tính lại cờ tại máy chủ và sắp theo % mức lệch giảm dần.`, { italic: true, size: 18, color: DRAFT_COLORS.muted }));
  return note + labTable(rankedLabs);
}

// Khung xác nhận bác sĩ + Phụ lục A, B chèn cuối tài liệu (sau trang 12/ của mẫu gốc)
export function closingBlock(data) {
  const sign = para(run("Bác sĩ duyệt & ký xác nhận: ", { bold: true, size: 22 }) + run(data.doctorLabel, { bold: true, size: 22, color: DRAFT_COLORS.boxText }), { fill: DRAFT_COLORS.boxFill, borderLeft: DRAFT_COLORS.boxText, indent: 120, before: 60, after: 20 })
    + para(run(`Thời điểm xác nhận: ${data.approvedAt}`, { size: 20 }), { fill: DRAFT_COLORS.boxFill, borderLeft: DRAFT_COLORS.boxText, indent: 120, after: 20 })
    + para(run(WORD_EXPORT_DISCLAIMER, { italic: true, size: 18, color: DRAFT_COLORS.muted }), { fill: DRAFT_COLORS.boxFill, borderLeft: DRAFT_COLORS.boxText, indent: 120, after: 60 });
  // Ngắt trang gắn vào chính tiêu đề (không dùng đoạn ngắt trang riêng) để không sinh trang trắng
  return titleLine("XÁC NHẬN RÀ SOÁT CỦA BÁC SĨ PHỤ TRÁCH", DRAFT_COLORS.boxText, { pageBreakBefore: true }) + sign
    + titleLine("PHỤ LỤC A — CHỖ CHỮ VIẾT TAY AI ĐỌC CHƯA CHẮC (BS XEM LẠI)", "B91C1C") + appendixA(data.parsedDraft.uncertainItems)
    + titleLine("PHỤ LỤC B — BẢNG TOÀN BỘ CHỈ SỐ XÉT NGHIỆM / THẺ MÁY (XẾP THEO MỨC LỆCH GIẢM DẦN)") + appendixB(data.rankedLabs);
}
