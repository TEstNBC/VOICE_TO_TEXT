// Dựng nội dung tài liệu Word (.docx) hoàn toàn trên RAM từ dữ liệu hồ sơ đã duyệt và chuẩn hóa.
// Trả về Buffer ZIP OOXML (50 4B 03 04) qua Packer.toBuffer, tuyệt đối không ghi file tạm ra ổ cứng.

import {
  AlignmentType, BorderStyle, Document, HeadingLevel, Packer, Paragraph,
  ShadingType, Table, TableCell, TableRow, TextRun, WidthType,
} from "docx";
import {
  CLINIC_HEADER_TITLE, DOCUMENT_MAIN_TITLE, WORD_COLORS, WORD_EXPORT_DISCLAIMER, WORD_FONT_FAMILY,
} from "./constants.js";

const LINE_BORDER = { style: BorderStyle.SINGLE, size: 4, color: WORD_COLORS.line };
const CELL_BORDERS = { top: LINE_BORDER, bottom: LINE_BORDER, left: LINE_BORDER, right: LINE_BORDER };
const TABLE_BORDERS = {
  ...CELL_BORDERS, insideHorizontal: LINE_BORDER, insideVertical: LINE_BORDER,
};
const CELL_MARGINS = { top: 80, bottom: 80, left: 120, right: 120 };
const BULLET_SOURCE_PATTERN = /^(-\s+.*?)(\s*\[Nguồn:\s*[^\]]+\])$/;

// Tạo đoạn chữ mặc định dùng font Be Vietnam Pro theo cỡ và màu dự án
function createRun(text, options = {}) {
  return new TextRun({ text: String(text ?? ""), font: WORD_FONT_FAMILY, size: 22, color: WORD_COLORS.ink, ...options });
}

// Tạo tiêu đề mục lớn (I, II, III, IV) có đường kẻ chân gọn gàng
function createSectionHeading(title) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 120 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: WORD_COLORS.line } },
    children: [createRun(title, { bold: true, size: 24, color: WORD_COLORS.brand })],
  });
}

// Tạo ô bảng chuẩn có viền mảnh, lề thoáng và tùy chọn màu nền
function createTableCell(children, widthPct, fillColor = "") {
  const options = { width: { size: widthPct, type: WidthType.PERCENTAGE }, borders: CELL_BORDERS, margins: CELL_MARGINS, children };
  if (fillColor) options.shading = { type: ShadingType.CLEAR, color: "auto", fill: fillColor };
  return new TableCell(options);
}

// Tạo ô bảng chứa một dòng văn bản đơn
function createTextCell(text, widthPct, runOpts = {}, fillColor = "") {
  return createTableCell([new Paragraph({ children: [createRun(text, runOpts)] })], widthPct, fillColor);
}

// Dựng bảng thông tin hành chính lượt khám 2 cột (tuyệt đối không có họ tên bệnh nhân)
function buildCaseInfoTable(data) {
  const rows = [
    ["Mã ca khám", data.caseId],
    ["Mã hồ sơ", data.recordCode],
    ["Tuổi / Giới tính", data.ageGender],
    ["Chuyên khoa", data.department],
    ["Phòng / Giờ khám", data.roomAndTime],
    ["Loại hình khám", data.visitType],
  ];
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: rows.map(([label, value]) =>
      new TableRow({
        children: [
          createTextCell(label, 32, { bold: true, color: WORD_COLORS.muted, size: 20 }, WORD_COLORS.pageBg),
          createTextCell(value, 68, { bold: label === "Mã ca khám", size: 21 }),
        ],
      })
    ),
  });
}

// Nhận diện dòng tiêu đề mục bên trong bản nháp (chữ in hoa hoặc mục gắn nhãn nguồn)
function isDraftSubheading(line) {
  if (!line || line.startsWith("-")) return false;
  if (line.includes("[Nguồn:")) return true;
  const letters = line.replace(/[^A-Za-zÀ-ỹ]/g, "");
  return Boolean(letters) && letters === letters.toUpperCase();
}

// Chuyển các dòng văn bản bản duyệt thành đoạn Word, in đậm tiêu đề mục và in nghiêng màu xám nhãn [Nguồn: ...]
function buildDraftParagraphs(draftLines) {
  const paragraphs = [];
  for (const rawLine of draftLines) {
    const line = rawLine.trim();
    if (!line || /^─+$/.test(line)) continue;
    if (line.startsWith("- ")) {
      const match = line.match(BULLET_SOURCE_PATTERN);
      const runs = match
        ? [createRun(match[1], { size: 21 }), createRun(match[2], { size: 19, italics: true, color: WORD_COLORS.muted })]
        : [createRun(line, { size: 21 })];
      paragraphs.push(new Paragraph({ spacing: { before: 40, after: 60 }, indent: { left: 220 }, children: runs }));
      continue;
    }
    if (isDraftSubheading(line)) {
      paragraphs.push(new Paragraph({ spacing: { before: 140, after: 60 }, children: [createRun(line, { bold: true, size: 21 })] }));
      continue;
    }
    paragraphs.push(new Paragraph({ spacing: { before: 40, after: 60 }, children: [createRun(line, { size: 21 })] }));
  }
  return paragraphs;
}

// Chọn mã màu hex hiển thị theo cờ mức độ chỉ số xét nghiệm đã tính lại ở server
function getLabFlagHexColor(flag) {
  if (flag === "high" || flag === "low") return WORD_COLORS.alert;
  if (flag === "normal") return WORD_COLORS.ok;
  return WORD_COLORS.muted;
}

// Dựng bảng 5 cột đối chiếu chỉ số xét nghiệm hoặc đoạn chú thích nếu không đính kèm phiếu
function buildLabElements(labItems) {
  if (!Array.isArray(labItems) || labItems.length === 0) {
    return [
      new Paragraph({
        spacing: { before: 60, after: 100 },
        children: [createRun("Không đính kèm phiếu xét nghiệm trong phiên này.", { italics: true, size: 21, color: WORD_COLORS.muted })],
      }),
    ];
  }
  const columns = [["Chỉ số", 28], ["Kết quả", 15], ["Đơn vị", 14], ["Tham chiếu", 23], ["Đối chiếu", 20]];
  const headerRow = new TableRow({
    tableHeader: true,
    children: columns.map(([title, width]) => createTextCell(title, width, { bold: true, size: 20 }, WORD_COLORS.headerBg)),
  });
  const dataRows = labItems.map((item) =>
    new TableRow({
      children: [
        createTextCell(item.name, 28, { size: 20 }),
        createTextCell(item.value, 15, { bold: true, size: 20 }),
        createTextCell(item.unit || "—", 14, { size: 20 }),
        createTextCell(item.reference || "—", 23, { size: 20, color: WORD_COLORS.muted }),
        createTextCell(item.flagLabel, 20, { bold: item.flag !== "unknown", size: 20, color: getLabFlagHexColor(item.flag) }),
      ],
    })
  );
  return [new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: TABLE_BORDERS, rows: [headerRow, ...dataRows] })];
}

// Dựng khung xác nhận chữ ký bác sĩ phụ trách và lưu ý an toàn
function buildSignatureBox(data) {
  const cell = createTableCell(
    [
      new Paragraph({
        spacing: { after: 60 },
        children: [
          createRun("Bác sĩ duyệt & ký xác nhận: ", { bold: true, size: 21 }),
          createRun(data.doctorLabel, { bold: true, size: 21, color: WORD_COLORS.brand }),
        ],
      }),
      new Paragraph({
        spacing: { after: 100 },
        children: [
          createRun("Thời điểm xác nhận: ", { bold: true, size: 20, color: WORD_COLORS.muted }),
          createRun(data.approvedAt, { size: 20 }),
        ],
      }),
      new Paragraph({ children: [createRun(WORD_EXPORT_DISCLAIMER, { italics: true, size: 19, color: WORD_COLORS.muted })] }),
    ],
    100,
    WORD_COLORS.pageBg
  );
  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: TABLE_BORDERS, rows: [new TableRow({ children: [cell] })] });
}

// Dựng toàn bộ tài liệu Word (.docx) chuẩn OOXML và đóng gói thành Buffer ngay trên RAM
export async function buildMedicalRecordDocxBuffer(templateData) {
  const doc = new Document({
    sections: [{
      children: [
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [createRun(CLINIC_HEADER_TITLE, { bold: true, size: 20, color: WORD_COLORS.muted })] }),
        new Paragraph({ heading: HeadingLevel.HEADING_1, alignment: AlignmentType.CENTER, spacing: { after: 80 }, children: [createRun(DOCUMENT_MAIN_TITLE, { bold: true, size: 30 })] }),
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 180 }, children: [createRun("Trạng thái hồ sơ: ĐÃ DUYỆT & KÝ", { bold: true, size: 21, color: WORD_COLORS.ok })] }),
        createSectionHeading("I. THÔNG TIN LƯỢT KHÁM"),
        buildCaseInfoTable(templateData),
        createSectionHeading("II. NỘI DUNG GHI NHẬN ĐÃ DUYỆT (KÈM NGUỒN ĐỐI CHIẾU)"),
        ...buildDraftParagraphs(templateData.draftLines),
        createSectionHeading("III. BẢNG ĐỐI CHIẾU CHỈ SỐ XÉT NGHIỆM"),
        ...buildLabElements(templateData.labItems),
        createSectionHeading("IV. XÁC NHẬN CỦA BÁC SĨ PHỤ TRÁCH"),
        buildSignatureBox(templateData),
      ],
    }],
  });
  return await Packer.toBuffer(doc);
}
