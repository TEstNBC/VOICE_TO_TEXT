// Dựng Mục 4/ TỔNG HỢP Bộ tứ chuẩn Việt Y: Huyết áp, pH, Glucose, Bảng Nhiệt 3 vùng, Bảng PI 8 kinh × 5 cột và 4f–4g.
// Tự động tô nền đỏ (#FADBD8) cho ô Nhiệt hoặc PI ngoài ngưỡng chuẩn và tô vàng cho các ô [trống] / [BS điền].

import { AlignmentType, Paragraph, Table, TableRow, WidthType } from "docx";
import { WORD_COLORS } from "./constants.js";
import {
  createAiDraftBox,
  createHighlightedParagraph,
  createRun,
  createSectionTitle,
  createSubTitle,
  createTextCell,
  TABLE_BORDERS,
} from "./docx-primitives.js";

// Helper dựng khối con (a), (b), (c) kèm khung xanh nháp (nếu có dữ liệu) và dòng YBS kết luận
function buildVitalSubBlock(title, boxLabel, lines) {
  return [
    createSubTitle(title),
    lines.length > 0
      ? createAiDraftBox(lines, boxLabel)
      : createHighlightedParagraph("Số liệu đo: [chưa có trong nguồn]"),
    createHighlightedParagraph("YBS kết luận = [BS điền]", { spacing: { before: 40, after: 80 } }),
  ];
}

// Dựng Bảng Nhiệt Lưu chuẩn 3 hàng (tô đỏ ô ngoài chuẩn từng vùng, tô vàng ô [trống])
function buildTemperatureTable(tempRows) {
  const cols = [
    ["Vùng đo", 28],
    ["Nhiệt độ °C", 20],
    ["Bình thường", 24],
    ["YBS Nhận xét", 28],
  ];
  const headerRow = new TableRow({
    tableHeader: true,
    children: cols.map(([label, width]) =>
      createTextCell(label, width, { bold: true, size: 18, color: WORD_COLORS.aiText }, { fillColor: WORD_COLORS.headerBg, highlight: false })
    ),
  });

  const dataRows = tempRows.map((row) => {
    const tempCellOpts = row.outOfRange
      ? { fillColor: WORD_COLORS.alertRedBg, alignment: AlignmentType.CENTER, highlight: false }
      : { alignment: AlignmentType.CENTER };
    const tempRunOpts = row.outOfRange
      ? { bold: true, size: 19, color: WORD_COLORS.alertRedText }
      : { bold: !row.isEmpty, size: 19 };

    return new TableRow({
      children: [
        createTextCell(row.label, 28, { bold: true, size: 18 }, { highlight: false }),
        createTextCell(row.tempRaw, 20, tempRunOpts, tempCellOpts),
        createTextCell(row.normalText, 24, { size: 18, color: WORD_COLORS.muted }, { alignment: AlignmentType.CENTER, highlight: false }),
        createTextCell(row.note || "[BS điền]", 28, { size: 18 }),
      ],
    });
  });

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [headerRow, ...dataRows],
  });
}

// Tạo ô chỉ số PI(T) hoặc PI(P): tô nền đỏ đậm nếu ngoài ngưỡng Tay (>3,5-<9) / Chân (>2,5-<7)
function buildPiValueCell(rawVal, isOutOfRange, widthPct) {
  if (isOutOfRange) {
    return createTextCell(
      rawVal,
      widthPct,
      { bold: true, size: 18, color: WORD_COLORS.alertRedText },
      { fillColor: WORD_COLORS.alertRedBg, alignment: AlignmentType.CENTER, highlight: false }
    );
  }
  return createTextCell(
    rawVal,
    widthPct,
    { bold: rawVal !== "[trống]", size: 18 },
    { alignment: AlignmentType.CENTER }
  );
}

// Dựng Bảng Lưu lượng thẩm thấu máu nuôi tế bào (PI) 8 hàng × 7 cột
function buildPiTable(piRows) {
  const cols = [
    ["Nhóm", 14],
    ["Kinh", 18],
    ["PI (T)<", 12],
    ["PI (P)<", 12],
    ["PR (T)", 11],
    ["PR (P)", 11],
    ["Sóng không đều / biên độ", 22],
  ];
  const headerRow = new TableRow({
    tableHeader: true,
    children: cols.map(([label, width]) =>
      createTextCell(label, width, { bold: true, size: 17, color: WORD_COLORS.aiText }, { fillColor: WORD_COLORS.headerBg, highlight: false })
    ),
  });

  const dataRows = piRows.map(
    (row) =>
      new TableRow({
        children: [
          createTextCell(row.group, 14, { bold: true, size: 17, color: WORD_COLORS.muted }, { fillColor: WORD_COLORS.pageBg, highlight: false }),
          createTextCell(row.label, 18, { bold: true, size: 18 }, { highlight: false }),
          buildPiValueCell(row.piLeft, row.piLeftOut, 12),
          buildPiValueCell(row.piRight, row.piRightOut, 12),
          createTextCell(row.prLeft, 11, { size: 18 }, { alignment: AlignmentType.CENTER }),
          createTextCell(row.prRight, 11, { size: 18 }, { alignment: AlignmentType.CENTER }),
          createTextCell(row.wave, 22, { size: 17 }),
        ],
      })
  );

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [headerRow, ...dataRows],
  });
}

// Dựng toàn bộ Mục 4/ (a..g) theo chuẩn Bệnh án Việt Y
export function buildSection4BoTuChuan(data) {
  const { parsedDraft } = data;
  return [
    createSectionTitle("4/ TỔNG HỢP NGUYÊN NHÂN ĐẾN KHÁM BỆNH VÀ HIỆN TRẠNG SỨC KHỎE BỆNH NHÂN"),
    ...buildVitalSubBlock(
      "(a) Áp huyết, nhịp tim, SpO2 (2 tay Trái / Phải)",
      "BẢN NHÁP 4a — ÁP HUYẾT, NHỊP TIM, SpO2",
      parsedDraft.sec4a
    ),
    ...buildVitalSubBlock(
      "(b) pH nước tiểu (7,00-7,45) & pH nước bọt (7,00-7,45)",
      "BẢN NHÁP 4b — pH NƯỚC TIỂU & NƯỚC BỌT",
      parsedDraft.sec4b
    ),
    ...buildVitalSubBlock(
      "(c) Glucose huyết (6-8mmol/l / 108-144mg/dl khi đói)",
      "BẢN NHÁP 4c — GLUCOSE HUYẾT",
      parsedDraft.sec4c
    ),
    createSubTitle("(d) Bảng Nhiệt Lưu chuẩn 3 hàng"),
    new Paragraph({
      spacing: { before: 0, after: 60 },
      children: [createRun("Ô ngoài khoảng chuẩn tự động tô nền đỏ cảnh báo; ô chưa đo ghi [trống].", { italics: true, size: 18, color: WORD_COLORS.muted })],
    }),
    buildTemperatureTable(parsedDraft.tempRows),
    createSubTitle("(e) Bảng Lưu lượng thẩm thấu máu nuôi tế bào (PI) — 8 kinh"),
    new Paragraph({
      spacing: { before: 0, after: 60 },
      children: [createRun("Chuẩn tham chiếu: TAY (>3,5 - <9) · CHÂN (>2,5 - <7). Ô PI ngoài khoảng chuẩn tô nền đỏ cảnh báo.", { italics: true, size: 18, color: WORD_COLORS.muted })],
    }),
    buildPiTable(parsedDraft.piRows),
    createSubTitle("(f) HCH tiêm vaccin Covid-19 / F0 & (g) Tóm lược 30 ngày, tiền sử, ưu tiên cắt nguy cơ"),
    parsedDraft.sec4fg.length > 0
      ? createAiDraftBox(parsedDraft.sec4fg, "BẢN NHÁP 4f–4g — TIỀN SỬ, TIÊM CHỦNG & ƯU TIÊN CẮT NGUY CƠ")
      : createHighlightedParagraph("Thông tin 4f–4g: [chưa có trong nguồn]"),
    createHighlightedParagraph("Danh mục nhắc YBS rà soát trước điều trị: [BS điền]"),
  ];
}
