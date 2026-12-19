// Dựng khung văn bản hướng dẫn mẫu chuẩn Mục 7/ -> 12/ và Tham khảo Dinh dưỡng "Cá Đồng" (.docx).
// Bác sĩ mở file Word chỉ việc giữ hoặc xóa toa không dùng và điền mốc hẹn tái khám.

import { Paragraph, Table, TableRow, WidthType } from "docx";
import { WORD_COLORS } from "./constants.js";
import {
  createHighlightedParagraph,
  createRun,
  createSectionTitle,
  createSubTitle,
  createTextCell,
  TABLE_BORDERS,
} from "./docx-primitives.js";
import {
  CA_DONG_NUTRITION,
  GUIDANCE_HEADNOTE,
  SEC10_SUPPORT,
  SEC11_AFTER_RX,
  SEC12_FOLLOWUP,
  SEC7_METHODS,
  SEC8_PRESCRIPTIONS,
  SEC9_SCHEDULE_ROWS,
} from "./viet-y-guidance-data.js";

// Dựng bảng Lịch trình sử dụng thuốc 2 cột cho Mục 9/
function buildScheduleTable() {
  const headerRow = new TableRow({
    tableHeader: true,
    children: [
      createTextCell("NGÀY / CÁCH DÙNG", 34, { bold: true, size: 18, color: WORD_COLORS.aiText }, { fillColor: WORD_COLORS.headerBg, highlight: false }),
      createTextCell("LOẠI THUỐC", 66, { bold: true, size: 18, color: WORD_COLORS.aiText }, { fillColor: WORD_COLORS.headerBg, highlight: false }),
    ],
  });
  const dataRows = SEC9_SCHEDULE_ROWS.map(
    ([timeLabel, drugText]) =>
      new TableRow({
        children: [
          createTextCell(timeLabel, 34, { bold: true, size: 18 }, { fillColor: WORD_COLORS.pageBg, highlight: false }),
          createTextCell(drugText, 66, { size: 18 }),
        ],
      })
  );

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [headerRow, ...dataRows],
  });
}

// Dựng toàn bộ khung mẫu chuẩn Mục 7/ -> 12/ và Dinh dưỡng "Cá Đồng"
export function buildStandardGuidanceSections() {
  const elements = [
    createSectionTitle("7/ PHƯƠNG PHÁP HỖ TRỢ ĐIỀU TRỊ KHÔNG DÙNG THUỐC"),
    ...SEC7_METHODS.map((line) => createHighlightedParagraph(line, { indentLeft: 140 })),
    createSectionTitle("8/ PHƯƠNG THUỐC ĐIỀU TRỊ"),
    new Paragraph({
      spacing: { before: 20, after: 80 },
      children: [createRun(GUIDANCE_HEADNOTE, { italics: true, bold: true, size: 19, color: WORD_COLORS.muted })],
    }),
  ];

  for (const rx of SEC8_PRESCRIPTIONS) {
    elements.push(createSubTitle(rx.name));
    for (const line of rx.lines) {
      elements.push(createHighlightedParagraph(line, { indentLeft: 160 }));
    }
  }

  elements.push(
    createSectionTitle("9/ BẢNG LỊCH TRÌNH SỬ DỤNG THUỐC"),
    buildScheduleTable(),
    createSectionTitle("10/ PHƯƠNG PHÁP HỖ TRỢ ĐÍNH KÈM")
  );

  for (const part of SEC10_SUPPORT) {
    elements.push(createSubTitle(part.subtitle));
    for (const line of part.lines) {
      elements.push(createHighlightedParagraph(line, { indentLeft: 140 }));
    }
  }

  elements.push(
    createSectionTitle("11/ SAU KHI NHẬN TOA THUỐC"),
    ...SEC11_AFTER_RX.map((line) => createHighlightedParagraph(line, { indentLeft: 120 })),
    createSectionTitle("12/ TRƯỚC KHI HẾT 01 ĐỢT THUỐC ĐIỀU TRỊ"),
    ...SEC12_FOLLOWUP.map((line) => createHighlightedParagraph(line, { indentLeft: 120 })),
    createSectionTitle('THAM KHẢO - DINH DƯỠNG "Cá Đồng"', WORD_COLORS.headingRed),
    ...CA_DONG_NUTRITION.map((line) => createHighlightedParagraph(line, { indentLeft: 120 }))
  );

  return elements;
}
