// Phần tính toán thuần của tờ Word trên màn hình: dựng model từ mẫu + nháp, và ghi một khung sửa về nháp.

import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "@/lib/merge/viet-y-editor-sync";
import { fillVietYTemplateXml } from "@/lib/word-export/viet-y-template-fill";
import { attachEditRegions, MEASURE_CELLS } from "@/lib/word-preview/edit-regions";
import { buildPreviewData } from "@/lib/word-preview/preview-data";
import { buildSheetModel } from "@/lib/word-preview/sheet-model";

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

// Dùng chung fillVietYTemplateXml với file tải về để màn hình khớp file. Trả null khi mẫu hỏng, không ném lỗi ra màn hình
export function buildPaperModel({ template, mergedDraft, currentCase, labItems }) {
  if (!template) return null;
  try {
    const data = buildPreviewData({ mergedDraft, currentCase, labItems });
    const documentXml = fillVietYTemplateXml(template.documentXml, data);
    const sheet = buildSheetModel({ documentXml, stylesXml: template.stylesXml, numberingXml: template.numberingXml, links: template.links });
    const blocks = attachEditRegions(sheet.blocks, mergedDraft);
    return { page: sheet.page, blocks, places: collectPlaces(blocks) };
  } catch {
    return null; // không log vì thông báo lỗi có thể chứa nội dung khám
  }
}

// Ghi chữ của một khung vào nháp. Trả về nháp mới và chữ mà nháp thật sự giữ cho khung đó.
// Dòng gõ trùng tiêu đề mẫu (ví dụ "(c) Bảng Stick") sẽ cắt khung làm đôi và nhân bản chữ ở lần gõ sau,
// nên thêm dấu "–" đầu dòng đó để nó vẫn là nội dung.
export function writeDraftBlock(draft, key, text) {
  const lines = String(text ?? "").replace(/\r\n/g, "\n").split("\n");
  for (let attempt = 0; ; attempt += 1) {
    const content = lines.join("\n");
    const nextDraft = replaceEditableBlockInDraft(draft, key, content);
    const stored = extractEditableBlocksFromDraft(nextDraft).blocks[key] ?? "";
    const cutAt = stored === "" && lines[0] !== "" ? 0 : stored.split("\n").length;
    if (stored === content || !lines[cutAt]?.trim() || attempt >= lines.length) return { nextDraft, stored };
    lines[cutAt] = `– ${lines[cutAt].trimStart()}`;
  }
}
