// Phần tính toán thuần của tờ Word trên màn hình: dựng model từ mẫu + nháp.

import { BADT_BOX_GROUPS, fillBadtTemplateXml } from "../../lib/word-export/badt-fill.js";
import { attachBadtEditRegions } from "../../lib/word-preview/badt-edit-regions.js";
import { MEASURE_CELLS } from "../../lib/word-preview/edit-regions.js";
import { buildPreviewData } from "../../lib/word-preview/preview-data.js";
import { buildSheetModel } from "../../lib/word-preview/sheet-model.js";

// Khóa ô (sec4d, sec4e) có số đo nằm ngay trong bảng này, không tính bảng lồng bên trong
export function measureKeysOfTable(table) {
  const cells = table.rows.flatMap((row) => row.cells).flatMap((cell) => cell.blocks);
  return [...new Set(cells.map((block) => MEASURE_CELLS[block.paraId]?.blockKey).filter(Boolean))];
}

// Chỗ hiện lời nhắc "Nguồn đã đổi" của từng ô: ưu tiên ở khung nháp, không có khung thì ở bảng số đo.
// Ô không có chỗ nào trên tờ giấy thì lời nhắc hiện ở đầu tờ.
function collectPlaces(blocks, places = { drafts: new Set(), tables: new Set() }) {
  for (const block of blocks) {
    if (block.type === "draft") {
      if (block.key) places.drafts.add(block.key);
      collectPlaces(block.blocks ?? [], places);
    } else if (block.type === "table") {
      measureKeysOfTable(block).forEach((key) => places.tables.add(key));
      block.rows.forEach((row) => row.cells.forEach((cell) => collectPlaces(cell.blocks, places)));
    }
  }
  return places;
}

// Tên cố định của khối: theo khóa ô hoặc paraId của mẫu. Khối không có tên cố định trả null
function fixedAnchorOf(block) {
  if (block.type === "draft") return block.key ? `draft-${block.key}` : null;
  if (block.type === "p") return block.paraId ? `p-${block.paraId}` : null;
  for (const { cells } of block.rows ?? []) {
    for (const cell of cells) {
      const paraId = cell.blocks.find((item) => item.paraId)?.paraId;
      if (paraId) return `table-${paraId}`;
    }
  }
  return null;
}

// Đặt khóa React cho các khối. Khối có tên cố định giữ khóa theo tên đó; khối không tên
// đánh số theo khối có tên đứng ngay trước (p-after-<khóa khối trước>-0...), đếm riêng từng loại.
// Nhờ vậy gõ thêm dòng ở một khung không làm đổi khóa khối ở chỗ khác, khung đang gõ không bị dời
export function keyedBlocks(blocks) {
  const seen = new Map();
  let previous = "start";
  let sinceFixed = new Map();
  return blocks.map((block) => {
    const anchor = fixedAnchorOf(block);
    if (anchor) {
      const count = seen.get(anchor) ?? 0;
      seen.set(anchor, count + 1);
      previous = `${anchor}-${count}`;
      sinceFixed = new Map();
      return { block, key: previous };
    }
    const kind = block.type === "draft" || block.type === "p" ? block.type : "table";
    const count = sinceFixed.get(kind) ?? 0;
    sinceFixed.set(kind, count + 1);
    return { block, key: `${kind}-after-${previous}-${count}` };
  });
}

// Mẫu phải có đủ mọi neo khung nháp của form BADT; thiếu (ví dụ trình duyệt còn giữ form cũ) thì coi là mẫu hỏng
const hasBadtAnchors = (documentXml) =>
  typeof documentXml === "string" && BADT_BOX_GROUPS.every(([paraId]) => documentXml.includes(`w14:paraId="${paraId}"`));

// Dùng chung fillBadtTemplateXml với file tải về để màn hình khớp file. Trả null khi mẫu hỏng, không ném lỗi ra màn hình
export function buildPaperModel({ template, mergedDraft, currentCase, labItems }) {
  if (!template || !hasBadtAnchors(template.documentXml)) return null;
  try {
    const data = buildPreviewData({ mergedDraft, currentCase, labItems });
    const documentXml = fillBadtTemplateXml(template.documentXml, data, { mode: "draft" });
    const sheet = buildSheetModel({ documentXml, stylesXml: template.stylesXml, numberingXml: template.numberingXml, links: template.links });
    const blocks = attachBadtEditRegions(sheet.blocks, mergedDraft);
    return { page: sheet.page, blocks, places: collectPlaces(blocks), isTooLong: data.isDraftTooLong === true };
  } catch {
    return null; // không log vì thông báo lỗi có thể chứa nội dung khám
  }
}
