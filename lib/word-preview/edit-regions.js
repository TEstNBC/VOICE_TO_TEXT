// Tiện ích dựng khối vùng sửa cho tờ Word trên màn hình (dùng chung cho badt-edit-regions.js).

import { WORD_EXPORT_DISCLAIMER } from "../word-export/constants.js";

const TITLE_APPENDIX_A = /^PHỤ LỤC A — CHỖ CHỮ VIẾT TAY/;
const TITLE_APPENDIX_B = /^PHỤ LỤC B — BẢNG TOÀN BỘ/;
// Lời dẫn cuối file Word ghi "đã được bác sĩ kiểm tra, ký xác nhận", không đúng với bản đang xem trên màn hình
export const PREVIEW_DISCLAIMER =
  "Bản xem trên màn hình, chưa phải bản ký xác nhận. Hệ thống phần mềm không tự chẩn đoán và không tự kê đơn thuốc. (Dữ liệu mẫu Giai đoạn 1).";

export const textOf = (block) => (block.inlines ?? []).map((item) => (item.type === "text" ? item.text : "")).join("");
// Đoạn do code chèn vào mẫu không có paraId; đoạn gốc của mẫu luôn có
export const isInserted = (block) => block?.type === "p" && !block.paraId;
export const region = (key, title, blocks = [], extra = {}) => ({ type: "draft", key, title, isEmpty: blocks.length === 0, blocks, ...extra });

// Phụ lục A chỉ xem (Word tự quét lại chữ chưa chắc) nhưng vẫn cần khóa để hiện "Nguồn đã đổi"
export function findAppendixA(blocks) {
  const start = blocks.findLastIndex((block) => isInserted(block) && TITLE_APPENDIX_A.test(textOf(block)));
  const end = blocks.findLastIndex((block) => isInserted(block) && TITLE_APPENDIX_B.test(textOf(block)));
  return start >= 0 && end > start ? [start, end] : null;
}

export function toPreviewDisclaimer(block) {
  if (!isInserted(block) || textOf(block) !== WORD_EXPORT_DISCLAIMER) return block;
  return { ...block, inlines: [{ ...block.inlines.find((item) => item.type === "text"), text: PREVIEW_DISCLAIMER }] };
}

// Nháp không có tiêu đề của ô thì không ghi ngược được: khung có chữ chuyển sang chỉ xem, khung trống bỏ hẳn
export function usableRegion(item, known) {
  if (!known || known[item.key] !== undefined) return [item];
  if (item.viewOnly) return item.blocks;
  return item.isEmpty ? [] : [{ ...item, key: null }];
}
