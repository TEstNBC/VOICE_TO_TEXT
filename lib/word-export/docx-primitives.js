// Thư viện primitive OOXML dùng chung cho toàn bộ các mục Bệnh án Việt Y (.docx trên RAM).
// Bao gồm tô vàng cụm chưa chắc chắn, định dạng nhãn [Nguồn: ...], khung nháp xanh AI và bảng biểu chuẩn.

import { BorderStyle, HeadingLevel, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import { WORD_COLORS, WORD_FONT_FAMILY } from "./constants.js";

export const LINE_BORDER = { style: BorderStyle.SINGLE, size: 4, color: WORD_COLORS.line };
export const CELL_BORDERS = { top: LINE_BORDER, bottom: LINE_BORDER, left: LINE_BORDER, right: LINE_BORDER };
export const TABLE_BORDERS = { ...CELL_BORDERS, insideHorizontal: LINE_BORDER, insideVertical: LINE_BORDER };
export const DEFAULT_CELL_MARGINS = { top: 75, bottom: 75, left: 110, right: 110 };

const AI_BOX_SOFT = { style: BorderStyle.SINGLE, size: 4, color: WORD_COLORS.aiBoxSoftBorder };
const AI_BOX_LEFT = { style: BorderStyle.SINGLE, size: 18, color: WORD_COLORS.aiBoxBorder };
const AI_BOX_BORDERS = { top: AI_BOX_SOFT, bottom: AI_BOX_SOFT, right: AI_BOX_SOFT, left: AI_BOX_LEFT };

const HIGHLIGHT_SPLIT_RE =
  /(\[(?:[^\[\]\n]*\?|[^\[\]\n]*không\s+rõ[^\[\]\n]*|chờ ghi âm|chưa có[^\[\]\n]*|trống|BS [^\[\]\n]*)\]|\[Nguồn:[^\[\]\n]+\])/gi;
const WARN_TAG_RE =
  /^\[(?:[^\[\]\n]*\?|[^\[\]\n]*không\s+rõ[^\[\]\n]*|chờ ghi âm|chưa có[^\[\]\n]*|trống|BS [^\[\]\n]*)\]$/i;
const SOURCE_TAG_RE = /^\[Nguồn:[^\[\]\n]+\]$/i;

// Tạo đoạn TextRun chuẩn dùng font Be Vietnam Pro theo cỡ và màu dự án
export function createRun(text, options = {}) {
  return new TextRun({ text: String(text ?? ""), font: WORD_FONT_FAMILY, size: 20, color: WORD_COLORS.ink, ...options });
}

// Tách chuỗi và tự tô nền vàng các thẻ cần BS rà soát, in nghiêng xám các nhãn [Nguồn: ...]
export function createHighlightedRuns(text, baseOptions = {}) {
  const str = String(text ?? "");
  if (!str) return [createRun("", baseOptions)];

  const parts = str.split(HIGHLIGHT_SPLIT_RE);
  const runs = [];
  for (const part of parts) {
    if (!part) continue;
    if (WARN_TAG_RE.test(part)) {
      runs.push(
        createRun(part, {
          ...baseOptions,
          bold: true,
          color: WORD_COLORS.warnYellowText,
          shading: { type: ShadingType.CLEAR, color: "auto", fill: WORD_COLORS.warnYellowBg },
        })
      );
    } else if (SOURCE_TAG_RE.test(part)) {
      runs.push(
        createRun(part, {
          ...baseOptions,
          italics: true,
          color: WORD_COLORS.muted,
          size: Math.max(16, (baseOptions.size ?? 20) - 2),
        })
      );
    } else {
      runs.push(createRun(part, baseOptions));
    }
  }
  return runs.length > 0 ? runs : [createRun(str, baseOptions)];
}

// Tạo ô bảng chuẩn có hỗ trợ màu nền, gộp cột (columnSpan) và lề
export function createCell(children, widthPct, options = {}) {
  const { fillColor = "", borders = CELL_BORDERS, margins = DEFAULT_CELL_MARGINS, columnSpan } = options;
  const cellOpts = { width: { size: widthPct, type: WidthType.PERCENTAGE }, borders, margins, children };
  if (columnSpan) cellOpts.columnSpan = columnSpan;
  if (fillColor) cellOpts.shading = { type: ShadingType.CLEAR, color: "auto", fill: fillColor };
  return new TableCell(cellOpts);
}

// Tạo ô bảng một đoạn văn bản có tự highlight các thẻ vàng/[Nguồn: ...]
export function createTextCell(text, widthPct, runOpts = {}, cellOpts = {}) {
  const { alignment, highlight = true, ...restCellOpts } = cellOpts;
  const runs = highlight ? createHighlightedRuns(text, runOpts) : [createRun(text, runOpts)];
  const paragraph = new Paragraph({ ...(alignment ? { alignment } : {}), spacing: { before: 15, after: 15 }, children: runs });
  return createCell([paragraph], widthPct, restCellOpts);
}

// Tạo tiêu đề mục lớn (1/..12/ hoặc Phụ lục) với đường gạch chân rõ ràng
export function createSectionTitle(title, color = WORD_COLORS.headingBlue) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 100 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: WORD_COLORS.line } },
    children: [createRun(title, { bold: true, size: 24, color })],
  });
}

// Tạo tiêu đề mục con ((a), (b), 7/1...) rõ ràng, gọn gàng
export function createSubTitle(title, color = WORD_COLORS.headingRed) {
  return new Paragraph({
    spacing: { before: 140, after: 60 },
    children: [createRun(title, { bold: true, size: 21, color })],
  });
}

// Tạo đoạn văn bản bình thường có tự động tô vàng thẻ chưa chắc chắn và nhãn nguồn
export function createHighlightedParagraph(text, options = {}) {
  const { indentLeft = 0, spacing = { before: 30, after: 50 }, runOpts = {} } = options;
  return new Paragraph({
    spacing,
    ...(indentLeft ? { indent: { left: indentLeft } } : {}),
    children: createHighlightedRuns(text, runOpts),
  });
}

// Tạo khung xanh dương nhạt (EBF3FF) chứa nội dung bản nháp do AI ghép để bác sĩ dễ nhận biết
export function createAiDraftBox(lines, titleLabel = "") {
  const cleanLines = Array.isArray(lines) && lines.length > 0 ? lines : ["[chưa có trong nguồn]"];
  const children = [];
  if (titleLabel) {
    children.push(
      new Paragraph({ spacing: { before: 0, after: 60 }, children: [createRun(titleLabel, { bold: true, size: 19, color: WORD_COLORS.aiText })] })
    );
  }
  for (const line of cleanLines) {
    const trimmed = String(line ?? "").trim();
    if (!trimmed) continue;
    children.push(
      new Paragraph({
        spacing: { before: 25, after: 45 },
        ...(trimmed.startsWith("- ") ? { indent: { left: 160 } } : {}),
        children: createHighlightedRuns(trimmed, { size: 20, color: WORD_COLORS.aiText }),
      })
    );
  }
  if (children.length === 0) {
    children.push(createHighlightedParagraph("[chưa có trong nguồn]", { runOpts: { size: 20 } }));
  }

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: AI_BOX_BORDERS,
    rows: [
      new TableRow({
        children: [
          createCell(children, 100, {
            fillColor: WORD_COLORS.aiBoxBg,
            borders: AI_BOX_BORDERS,
            margins: { top: 85, bottom: 85, left: 150, right: 130 },
          }),
        ],
      }),
    ],
  });
}
