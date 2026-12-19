// Dựng phần Header Phòng khám Việt Y và Mục 1/ (Thông tin cá nhân), 2/ (Bệnh chứng), 3/ (Xét nghiệm Top 10).
// Dùng chung hàm buildRankedLabTable cho cả Mục 3 và Phụ lục B để tránh trùng lặp mã nguồn.

import { AlignmentType, HeadingLevel, Paragraph, Table, TableRow, WidthType } from "docx";
import { splitLabSystemAndName } from "../labs/lab-priority.js";
import { CLINIC_HEADER_TITLE, CLINIC_SUB_ADDRESS, DOCUMENT_MAIN_TITLE, WORD_COLORS } from "./constants.js";
import {
  createAiDraftBox, createCell, createHighlightedParagraph, createRun, createSectionTitle, createSubTitle, createTextCell, TABLE_BORDERS,
} from "./docx-primitives.js";

// Lấy màu nền và màu chữ cho cột Hướng chỉ số xét nghiệm (high = hồng, low = xanh dương)
function getFlagStyle(flag) {
  if (flag === "high") return { fill: WORD_COLORS.highBg, color: WORD_COLORS.highText, bold: true };
  if (flag === "low") return { fill: WORD_COLORS.lowBg, color: WORD_COLORS.lowText, bold: true };
  if (flag === "normal") return { fill: "", color: WORD_COLORS.ok, bold: false };
  return { fill: "", color: WORD_COLORS.muted, bold: false };
}

// Dựng bảng chỉ số xét nghiệm 6 cột đã sắp xếp mức lệch giảm dần (dùng chung Mục 3 và Phụ lục B)
export function buildRankedLabTable(items) {
  const cols = [["#", 6], ["Hệ thống / Chỉ số", 32], ["Khoảng tham chiếu", 20], ["Kết quả", 16], ["Hướng", 14], ["Lệch", 12]];
  const headerRow = new TableRow({
    tableHeader: true,
    children: cols.map(([t, w]) => createTextCell(t, w, { bold: true, size: 18, color: WORD_COLORS.aiText }, { fillColor: WORD_COLORS.headerBg, highlight: false })),
  });
  const dataRows = items.map((lab, idx) => {
    const { systemLabel, metricName } = splitLabSystemAndName(lab.name);
    const displayName = systemLabel ? `${systemLabel} · ${metricName}` : metricName;
    const resultText = lab.unit ? `${lab.value} ${lab.unit}` : lab.value;
    const st = getFlagStyle(lab.flag);
    const devText = Number.isFinite(lab.deviationPercent) ? `${lab.deviationPercent}%` : lab.isBorderline ? "Sát biên" : "—";

    return new TableRow({
      children: [
        createTextCell(String(idx + 1), 6, { size: 18, color: WORD_COLORS.muted }, { alignment: AlignmentType.CENTER, highlight: false }),
        createTextCell(displayName, 32, { size: 18 }, { highlight: false }),
        createTextCell(lab.reference || "—", 20, { size: 18, color: WORD_COLORS.muted }, { highlight: false }),
        createTextCell(resultText, 16, { bold: true, size: 18 }, { highlight: false }),
        createTextCell(lab.flagLabel, 14, { bold: st.bold, size: 18, color: st.color }, { fillColor: st.fill, highlight: false }),
        createTextCell(devText, 12, { bold: Number.isFinite(lab.deviationPercent), size: 18, color: st.color }, { alignment: AlignmentType.RIGHT, fillColor: st.fill, highlight: false }),
      ],
    });
  });
  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: TABLE_BORDERS, rows: [headerRow, ...dataRows] });
}

// Dựng hộp tiêu đề phòng khám Việt Y và thông báo trạng thái đã duyệt đầu trang
function buildClinicBanner(data) {
  const noticeBox = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [
      new TableRow({
        children: [
          createCell(
            [
              new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 20, after: 40 }, children: [createRun("BẢN NHÁP DO AI GHÉP — ĐÃ ĐƯỢC BÁC SĨ RÀ SOÁT & KÝ DUYỆT", { bold: true, size: 19, color: WORD_COLORS.ok })] }),
              new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 0, after: 20 }, children: [createRun(`Bác sĩ phụ trách: ${data.doctorLabel} · Xác nhận: ${data.approvedAt}`, { size: 18, color: WORD_COLORS.muted })] }),
            ],
            100,
            { fillColor: WORD_COLORS.headerBg }
          ),
        ],
      }),
    ],
  });

  return [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 40 }, children: [createRun(CLINIC_HEADER_TITLE, { bold: true, size: 21, color: WORD_COLORS.headingBlue })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 80 }, children: [createRun(CLINIC_SUB_ADDRESS, { size: 17, color: WORD_COLORS.muted })] }),
    new Paragraph({ heading: HeadingLevel.HEADING_1, alignment: AlignmentType.CENTER, spacing: { after: 100 }, children: [createRun(DOCUMENT_MAIN_TITLE, { bold: true, size: 30, color: WORD_COLORS.headingRed })] }),
    noticeBox,
  ];
}

// Dựng bảng Mục 1/ Thông tin cá nhân ẩn danh hoàn toàn theo Mã ca khám (Giai đoạn 1)
function buildSection1Table(data) {
  const m = data.parsedDraft.metrics;
  const agePart = m.birthYearText ? `${m.birthYearText} · ${data.ageText} tuổi` : `${data.ageText} tuổi`;
  const weightBmi = `${m.weightText || "[chưa có trong nguồn]"} · BMI: ${m.bmiText || "[chưa có]"}`;
  const rows = [
    ["Ngày / Giờ khám", `${m.examDateText || "Theo phiên"} · ${data.visitTimeText}`, "Mã ca & Hồ sơ", `${data.caseId} · ${data.recordCode}`],
    ["Giới tính", data.genderText, "Năm sinh / Tuổi", agePart],
    ["Thể trọng & BMI", weightBmi, "Chiều cao", m.heightText || "[chưa có trong nguồn]"],
    ["Khoa / Phòng", `${data.department} · ${data.roomText} (${data.visitType})`, "Địa chỉ / SĐT / Email", "[Ẩn danh theo quy chế bảo mật]"],
  ];

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: rows.map(([l1, v1, l2, v2]) =>
      new TableRow({
        children: [
          createTextCell(l1, 20, { bold: true, size: 18, color: WORD_COLORS.muted }, { fillColor: WORD_COLORS.pageBg, highlight: false }),
          createTextCell(v1, 30, { size: 19 }),
          createTextCell(l2, 20, { bold: true, size: 18, color: WORD_COLORS.muted }, { fillColor: WORD_COLORS.pageBg, highlight: false }),
          createTextCell(v2, 30, { bold: l2 === "Mã ca & Hồ sơ", size: 19 }),
        ],
      })
    ),
  });
}

// Dựng phần đầu tài liệu: Banner, Mục 1/, Mục 2/ và Mục 3/
export function buildSections1To3(data) {
  const { parsedDraft, rankedLabs, labCounts } = data;
  const elements = [...buildClinicBanner(data), createSectionTitle("1/ THÔNG TIN CÁ NHÂN (ẨN DANH GIAI ĐOẠN 1)"), buildSection1Table(data)];
  if (parsedDraft.sec1.length > 0) elements.push(createAiDraftBox(parsedDraft.sec1, "GHI CHÚ NHÂN TRẮC / HÀNH CHÍNH TỪ BẢN NHÁP"));

  elements.push(
    createSectionTitle("2/ HIỆN TRẠNG BỆNH CHỨNG VÀ XÉT CHẨN"),
    createSubTitle("(a) Nguyên nhân đến khám & lời khai bệnh chứng"),
    createAiDraftBox(parsedDraft.sec2a, "BẢN NHÁP MỤC 2a — GHI NHẬN TỪ NGUỒN KHÁM"),
    createSubTitle("(b) Đề nghị / Ưu tiên của bệnh nhân"),
    parsedDraft.sec2b.length > 0 ? createAiDraftBox(parsedDraft.sec2b, "BẢN NHÁP MỤC 2b — ĐỀ NGHỊ CỦA BN") : createHighlightedParagraph("Đề nghị / Ưu tiên của BN: [chưa có trong nguồn]"),
    createSubTitle("(c) Bảng Stick tiếp nhận (1)–(56)"),
    parsedDraft.sec2c.length > 0 ? createAiDraftBox(parsedDraft.sec2c, "BẢN NHÁP MỤC 2c — BẢNG STICK TIẾP NHẬN") : createHighlightedParagraph("Bảng Stick (1)–(56): [BS đánh dấu trên phiếu hoặc chưa ghi nhận]"),
    createSectionTitle("3/ HIỆN TRẠNG TỪ XÉT NGHIỆM & XÉT CHẨN HÌNH ẢNH")
  );

  if (parsedDraft.sec3Notes.length > 0) elements.push(createAiDraftBox(parsedDraft.sec3Notes, "GHI CHÚ XÉT NGHIỆM / THẺ MÁY TỪ BẢN NHÁP"));
  if (rankedLabs.length === 0) {
    elements.push(createHighlightedParagraph("Không đính kèm phiếu xét nghiệm trong phiên này.", { runOpts: { italics: true, size: 20, color: WORD_COLORS.muted } }));
    return elements;
  }

  const summaryParts = [`Tổng ${labCounts.total} chỉ số`];
  if (labCounts.highCount > 0) summaryParts.push(`${labCounts.highCount} Cao`);
  if (labCounts.lowCount > 0) summaryParts.push(`${labCounts.lowCount} Thấp`);
  if (labCounts.borderlineCount > 0) summaryParts.push(`${labCounts.borderlineCount} sát biên`);
  if (labCounts.normalHiddenCount > 0) summaryParts.push(`${labCounts.normalHiddenCount} bình thường`);
  if (labCounts.unknownCount > 0) summaryParts.push(`${labCounts.unknownCount} chưa đối chiếu`);

  const topTen = rankedLabs.slice(0, 10);
  elements.push(
    new Paragraph({
      spacing: { before: 40, after: 80 },
      children: [createRun(`Tóm tắt xét nghiệm: ${summaryParts.join(" · ")}. `, { bold: true, size: 19 }), createRun(`Top ${topTen.length} chỉ số ưu tiên chú ý:`, { size: 19, color: WORD_COLORS.muted })],
    }),
    buildRankedLabTable(topTen)
  );
  if (rankedLabs.length > 10) {
    elements.push(new Paragraph({ spacing: { before: 60, after: 60 }, children: [createRun(`Đang hiển thị Top 10/${rankedLabs.length} chỉ số lệch mạnh nhất; toàn bộ chỉ số xem tại PHỤ LỤC B.`, { italics: true, size: 18, color: WORD_COLORS.muted })] }));
  }
  return elements;
}
