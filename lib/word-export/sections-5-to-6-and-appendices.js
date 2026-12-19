// Dựng Mục 5/ (Mạch lý Lục bộ), 6/ (Định hướng điều trị), Khung ký duyệt bác sĩ và Phụ lục A & B.
// Tái sử dụng buildRankedLabTable cho Phụ lục B để hiển thị trọn vẹn tối đa 100 chỉ số xét nghiệm/thẻ máy.

import { AlignmentType, Paragraph, Table, TableRow, WidthType } from "docx";
import { WORD_COLORS, WORD_EXPORT_DISCLAIMER } from "./constants.js";
import {
  createAiDraftBox,
  createCell,
  createHighlightedParagraph,
  createRun,
  createSectionTitle,
  createTextCell,
  TABLE_BORDERS,
} from "./docx-primitives.js";
import { buildRankedLabTable } from "./sections-1-to-3.js";

const PULSE_POSITIONS = [
  "Tam chẩn (Tả/Hữu tam chẩn)",
  "Thốn (Tâm / Phế)",
  "Quan (Can / Tỳ)",
  "Xích (Thận âm / Thận dương)",
];

// Dựng bảng Lục bộ mạch lý Trái / Phải (không tự suy diễn nội dung từng ô)
function buildPulseTable() {
  const headerRow = new TableRow({
    tableHeader: true,
    children: [
      createTextCell("Bộ vị", 28, { bold: true, size: 18, color: WORD_COLORS.aiText }, { fillColor: WORD_COLORS.headerBg, highlight: false }),
      createTextCell("Tả (Trái) — Ghi nhận / Ký hiệu", 36, { bold: true, size: 18, color: WORD_COLORS.aiText }, { fillColor: WORD_COLORS.headerBg, highlight: false }),
      createTextCell("Hữu (Phải) — Ghi nhận / Ký hiệu", 36, { bold: true, size: 18, color: WORD_COLORS.aiText }, { fillColor: WORD_COLORS.headerBg, highlight: false }),
    ],
  });
  const rows = PULSE_POSITIONS.map(
    (label) =>
      new TableRow({
        children: [
          createTextCell(label, 28, { bold: true, size: 18 }, { fillColor: WORD_COLORS.pageBg, highlight: false }),
          createTextCell("[BS điền]", 36, { size: 18 }),
          createTextCell("[BS điền]", 36, { size: 18 }),
        ],
      })
  );
  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: TABLE_BORDERS, rows: [headerRow, ...rows] });
}

// Dựng Mục 5/ (Nội năng sinh học mạch lý) và Mục 6/ (Định hướng điều trị (0)..(10))
export function buildSections5To6(data) {
  const { parsedDraft } = data;
  const orientationItems = Array.from({ length: 10 }, (_, idx) =>
    createHighlightedParagraph(`(${idx + 1}) Định hướng mục ${idx + 1}: [BS điền]`, { indentLeft: 140 })
  );

  return [
    createSectionTitle("5/ NỘI NĂNG SINH HỌC THỂ HIỆN MẠCH LÝ (BS ĐIỀU TRỊ)"),
    parsedDraft.sec5.length > 0
      ? createAiDraftBox(parsedDraft.sec5, "BẢN NHÁP MỤC 5 — ĐỊNH DANH MẠCH & KÝ HIỆU VIẾT TAY")
      : createHighlightedParagraph("Định danh mạch viết tay: [chưa có trong nguồn]"),
    new Paragraph({
      spacing: { before: 80, after: 40 },
      children: [createRun("Bảng Lục bộ mạch lý Trái / Phải:", { bold: true, size: 19, color: WORD_COLORS.ink })],
    }),
    buildPulseTable(),
    createSectionTitle("6/ ĐỊNH HƯỚNG ĐIỀU TRỊ"),
    parsedDraft.sec6.length > 0
      ? createAiDraftBox(parsedDraft.sec6, "MỤC (0) ƯU TIÊN CẮT NGUY CƠ (TỪ NGUỒN VIẾT TAY)")
      : createHighlightedParagraph("(0) Ưu tiên cắt nguy cơ: [BS điền]", { indentLeft: 140 }),
    ...orientationItems,
  ];
}

// Dựng khung xác nhận ký duyệt của bác sĩ phiên hiện tại kèm tuyên bố an toàn
export function buildSignatureBox(data) {
  const cell = createCell(
    [
      new Paragraph({
        spacing: { after: 60 },
        children: [
          createRun("Bác sĩ duyệt & ký xác nhận: ", { bold: true, size: 20 }),
          createRun(data.doctorLabel, { bold: true, size: 20, color: WORD_COLORS.brand }),
        ],
      }),
      new Paragraph({
        spacing: { after: 80 },
        children: [
          createRun("Thời điểm xác nhận: ", { bold: true, size: 19, color: WORD_COLORS.muted }),
          createRun(data.approvedAt, { size: 19 }),
        ],
      }),
      new Paragraph({
        children: [createRun(WORD_EXPORT_DISCLAIMER, { italics: true, size: 18, color: WORD_COLORS.muted })],
      }),
    ],
    100,
    { fillColor: WORD_COLORS.pageBg }
  );

  return [
    createSectionTitle("XÁC NHẬN KÝ DUYỆT CỦA BÁC SĨ PHỤ TRÁCH"),
    new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: TABLE_BORDERS, rows: [new TableRow({ children: [cell] })] }),
  ];
}

// Dựng bảng Phụ lục A liệt kê các chỗ chữ viết tay AI đọc chưa chắc để bác sĩ rà soát lại
function buildAppendixATable(uncertainItems) {
  if (!Array.isArray(uncertainItems) || uncertainItems.length === 0) {
    return [
      createHighlightedParagraph("Không ghi nhận cụm chữ viết tay đánh dấu chưa chắc chắn trong bản nháp.", {
        runOpts: { italics: true, size: 19, color: WORD_COLORS.muted },
      }),
    ];
  }
  const headerRow = new TableRow({
    tableHeader: true,
    children: [
      createTextCell("STT", 10, { bold: true, size: 18, color: WORD_COLORS.aiText }, { alignment: AlignmentType.CENTER, fillColor: WORD_COLORS.headerBg, highlight: false }),
      createTextCell("Ngữ cảnh / Vị trí dòng", 48, { bold: true, size: 18, color: WORD_COLORS.aiText }, { fillColor: WORD_COLORS.headerBg, highlight: false }),
      createTextCell("Cụm cần BS rà soát", 42, { bold: true, size: 18, color: WORD_COLORS.aiText }, { fillColor: WORD_COLORS.headerBg, highlight: false }),
    ],
  });
  const rows = uncertainItems.map((item, idx) =>
    new TableRow({
      children: [
        createTextCell(String(idx + 1), 10, { size: 18, color: WORD_COLORS.muted }, { alignment: AlignmentType.CENTER, highlight: false }),
        createTextCell(item.contextLabel || `Dòng ${item.lineNumber}`, 48, { size: 18 }, { highlight: false }),
        createTextCell(item.marker, 42, { size: 18 }),
      ],
    })
  );
  return [new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: TABLE_BORDERS, rows: [headerRow, ...rows] })];
}

// Dựng Phụ lục A (chữ viết tay chưa chắc) và Phụ lục B (toàn bộ chỉ số xét nghiệm / thẻ máy)
export function buildAppendicesAAndB(data) {
  const { parsedDraft, rankedLabs } = data;
  const elements = [
    createSectionTitle("PHỤ LỤC A — CHỖ CHỮ VIẾT TAY AI ĐỌC CHƯA CHẮC (BS XEM LẠI)", WORD_COLORS.headingRed),
    ...buildAppendixATable(parsedDraft.uncertainItems),
    createSectionTitle("PHỤ LỤC B — BẢNG TOÀN BỘ CHỈ SỐ XÉT NGHIỆM / THẺ MÁY (XẾP THEO MỨC LỆCH GIẢM DẦN)"),
  ];

  if (rankedLabs.length === 0) {
    elements.push(
      createHighlightedParagraph("Không đính kèm phiếu xét nghiệm trong phiên này.", {
        runOpts: { italics: true, size: 19, color: WORD_COLORS.muted },
      })
    );
    return elements;
  }

  elements.push(
    new Paragraph({
      spacing: { before: 20, after: 80 },
      children: [
        createRun(`Danh sách đầy đủ ${rankedLabs.length} chỉ số đã tính lại cờ tại máy chủ và sắp theo % mức lệch giảm dần.`, {
          italics: true,
          size: 18,
          color: WORD_COLORS.muted,
        }),
      ],
    }),
    buildRankedLabTable(rankedLabs)
  );
  return elements;
}
