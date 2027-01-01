// Gom các đoạn của khung "BẢN NHÁP" trên tờ mẫu thành khối sửa được, gắn khóa ô của nháp.
// Nhận khung theo VỊ TRÍ neo của mẫu, không dò theo chữ: bác sĩ có gõ "BẢN NHÁP · MỤC 2b" trong ô cũng không gom nhầm.

import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../merge/viet-y-editor-sync.js";
import { WORD_EXPORT_DISCLAIMER } from "../word-export/constants.js";
import { listHiddenLines } from "./measure-rows.js";
import { buildPreviewData } from "./preview-data.js";

export { MEASURE_CELLS } from "./measure-cell-map.js";

// [khóa ô, tiêu đề khung, paraId neo, vị trí] khớp BOX_ANCHORS trong lib/word-export/viet-y-template-fill.js
const REGIONS = [
  ["sec1", "MỤC 1 · THÔNG TIN CÁ NHÂN", "22E16BA2", "before"],
  ["sec2a", "MỤC 2a · NGUYÊN NHÂN ĐẾN KHÁM", "3CEAE458", "after"],
  ["sec2b", "MỤC 2b · ĐỀ NGHỊ CỦA BỆNH NHÂN", "1A46CA2E", "after"],
  ["sec2c", "MỤC 2c · BẢNG STICK", "28C701C2", "after"],
  ["sec3", "MỤC 3 · GHI CHÚ XÉT NGHIỆM / THẺ MÁY", "74EA97E4", "after"],
  ["sec4a", "MỤC 4a · ÁP HUYẾT", "0BEB4B30", "after"],
  ["sec4b", "MỤC 4b · pH NƯỚC TIỂU / NƯỚC BỌT", "5CB035E5", "after"],
  ["sec4c", "MỤC 4c · GLUCOSE HUYẾT", "6F107AA4", "after"],
  ["sec4d", "MỤC 4d · THAM CHIẾU NHIỆT LƯU", "5FABB27B", "before"],
  ["sec4fg", "MỤC 4f–4g · TÓM LƯỢC, TIỀN SỬ, ƯU TIÊN CẮT NGUY CƠ", "55F5A587", "after"],
  ["sec5", "MỤC 5 · MẠCH LÝ", "5C40B923", "before"],
  ["sec6", "MỤC 6 · ĐỊNH HƯỚNG ĐIỀU TRỊ (0)", "3A0B5B57", "after"],
];
// Đoạn "(f) HCH tiêm vaccin..." của mẫu, đứng ngay sau bảng PI: neo của 4e (trước) và 4f (sau)
const VACCINE_ANCHOR = "4843392F";
const TITLE_4D = "MỤC 4d · NHIỆT LƯU (SỬA CẢ Ô)";
const TITLE_4E = "MỤC 4e · PI 8 KINH (SỬA CẢ Ô)";
const TITLE_4F = "MỤC 4f · TIÊM CHỦNG / F0";
const TITLE_4G = "MỤC 4g · TIỀN SỬ, ƯU TIÊN CẮT NGUY CƠ, GHI CHÚ BÁC SĨ";
const TITLE_APPENDIX_A = /^PHỤ LỤC A — CHỖ CHỮ VIẾT TAY/;
const TITLE_APPENDIX_B = /^PHỤ LỤC B — BẢNG TOÀN BỘ/;
// Lời dẫn cuối file Word ghi "đã được bác sĩ kiểm tra, ký xác nhận", không đúng với bản đang xem trên màn hình
export const PREVIEW_DISCLAIMER =
  "Bản xem trên màn hình, chưa phải bản ký xác nhận. Hệ thống phần mềm không tự chẩn đoán và không tự kê đơn thuốc. (Dữ liệu mẫu Giai đoạn 1).";

export const textOf = (block) => (block.inlines ?? []).map((item) => (item.type === "text" ? item.text : "")).join("");
// Đoạn do code chèn vào mẫu không có paraId; đoạn gốc của mẫu luôn có
export const isInserted = (block) => block?.type === "p" && !block.paraId;
export const region = (key, title, blocks = [], extra = {}) => ({ type: "draft", key, title, isEmpty: blocks.length === 0, blocks, ...extra });

// Khoảng [start, end) của khung cạnh neo; start === end nghĩa là không có khung (ô trống)
function findBox(blocks, anchor, where, title) {
  let start = anchor + 1;
  if (where === "before") {
    start = anchor;
    while (isInserted(blocks[start - 1])) start -= 1;
  }
  if (!isInserted(blocks[start]) || textOf(blocks[start]) !== `BẢN NHÁP · ${title}`) {
    const at = where === "before" ? anchor : anchor + 1;
    return [at, at];
  }
  // Khung luôn kết thúc bằng một đoạn trống; dòng nháp không bao giờ trống
  let end = start + 1;
  while (isInserted(blocks[end]) && textOf(blocks[end]) !== "") end += 1;
  return [start, isInserted(blocks[end]) ? end + 1 : end];
}

// Khung Word gộp 4f và 4g: tách theo số dòng thuộc 4f trong nháp để mỗi ô sửa đúng phần của mình
function splitVaccineBox(boxBlocks, title, mergedDraft) {
  if (typeof mergedDraft !== "string") return { regionF: region("sec4f", TITLE_4F), after: [region("sec4fg", title, boxBlocks)] };
  const onlyF = buildPreviewData({ mergedDraft: replaceEditableBlockInDraft(mergedDraft, "sec4fg", "") }).parsedDraft.sec4fg.length;
  const total = Math.max(boxBlocks.length - 2, 0); // trừ đoạn tiêu đề và đoạn trống cuối khung
  const cut = Math.min(onlyF, total);
  if (cut === 0) return { regionF: region("sec4f", TITLE_4F), after: [region("sec4fg", title, boxBlocks)] };
  if (cut === total) return { regionF: null, after: [region("sec4f", title, boxBlocks), region("sec4fg", TITLE_4G)] };
  return { regionF: null, after: [region("sec4f", TITLE_4F, boxBlocks.slice(0, cut + 1)), region("sec4fg", TITLE_4G, boxBlocks.slice(cut + 1))] };
}

// Phụ lục A chỉ xem (Word tự quét lại chữ chưa chắc) nhưng vẫn cần khóa để hiện "Nguồn đã đổi" như tờ cũ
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

// blocks của mỗi khối draft gồm cả đoạn tiêu đề "BẢN NHÁP · ..." và đoạn trống cuối, nên trải ra là đúng thứ tự gốc.
// Nên truyền mergedDraft (nháp gốc) để tách 4f/4g, báo hiddenLines và bỏ khóa của ô mà nháp không có tiêu đề mục.
export function attachEditRegions(blocks, mergedDraft) {
  const hasDraft = typeof mergedDraft === "string";
  const known = hasDraft ? extractEditableBlocksFromDraft(mergedDraft).blocks : null;
  const patches = []; // { start, end, items }: thay đoạn [start, end) bằng items
  const patch = (start, end, items) => patches.push({ start, end, items });
  const wholeCell = (key, title, boxBlocks) => {
    const hiddenLines = hasDraft ? listHiddenLines(mergedDraft, key) : [];
    if (hiddenLines.length === 0) return region(key, title, boxBlocks);
    return region(key, `${title} · có ${hiddenLines.length} dòng không in đủ ra Word`, boxBlocks, { hiddenLines });
  };

  const vaccine = blocks.findIndex((block) => block.paraId === VACCINE_ANCHOR);
  if (vaccine >= 0) patch(vaccine, vaccine, [wholeCell("sec4e", TITLE_4E, [])]);

  for (const [key, title, paraId, where] of REGIONS) {
    const anchor = blocks.findIndex((block) => block.paraId === paraId);
    if (anchor < 0) continue;
    const [start, end] = findBox(blocks, anchor, where, title);
    const boxBlocks = blocks.slice(start, end);
    if (key === "sec4fg") {
      const { regionF, after } = splitVaccineBox(boxBlocks, title, mergedDraft);
      if (regionF && vaccine >= 0) patch(vaccine + 1, vaccine + 1, [regionF]);
      patch(start, end, after);
    } else if (key === "sec4d") {
      patch(start, end, [wholeCell(key, end > start ? title : TITLE_4D, boxBlocks)]);
    } else {
      patch(start, end, [region(key, title, boxBlocks)]);
    }
  }
  const appendix = findAppendixA(blocks);
  if (appendix) patch(...appendix, [region("appendixA", "PHỤ LỤC A", blocks.slice(...appendix), { viewOnly: true })]);

  const out = [];
  let at = 0;
  for (const { start, end, items } of patches.sort((a, b) => a.start - b.start || a.end - b.end)) {
    out.push(...blocks.slice(at, start).map(toPreviewDisclaimer), ...items.flatMap((item) => usableRegion(item, known)));
    at = end;
  }
  return [...out, ...blocks.slice(at).map(toPreviewDisclaimer)];
}
