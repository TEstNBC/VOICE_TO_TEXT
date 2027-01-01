// T132: gom các đoạn của khung "BẢN NHÁP" trên form BADT mới thành khối sửa được, gắn khóa ô của nháp.
// Nhận khung theo VỊ TRÍ neo (w14:paraId) và cấu trúc khung xanh draftBox, không quét chữ trên tài liệu.

import { extractEditableBlocksFromDraft, listDraftLines } from "../merge/viet-y-editor-sync.js";
import { BADT_BOX_GROUPS } from "../word-export/badt-fill.js";
import {
  PREVIEW_DISCLAIMER, findAppendixA, isInserted, region, textOf, toPreviewDisclaimer, usableRegion,
} from "./edit-regions.js";
import { buildPreviewData } from "./preview-data.js";

export { PREVIEW_DISCLAIMER };

// Đoạn thân khung draftBox có nền #EEF3FB; đoạn đệm kết thúc khung không có nền và rỗng chữ.
// Nhờ phân biệt nền khung, các đoạn PI / YBS do code chèn cạnh neo không bao giờ bị gom nhầm vào khung.
const isBoxFill = (block, hasCss) =>
  isInserted(block) && (hasCss ? block.style?.backgroundColor === "#EEF3FB" : textOf(block) !== "");
const isBoxSpacer = (block, hasCss) =>
  isInserted(block) && (!hasCss || !block.style?.backgroundColor) && textOf(block) === "";

// Đọc một khung đứng ngay tại cursor (vị trí "after" neo)
function readBoxAfter(blocks, cursor, title, hasCss) {
  if (!isBoxFill(blocks[cursor], hasCss) || textOf(blocks[cursor]) !== `BẢN NHÁP · ${title}`) {
    return [cursor, cursor];
  }
  let end = cursor + 1;
  while (isBoxFill(blocks[end], hasCss)) end += 1;
  return [cursor, isBoxSpacer(blocks[end], hasCss) ? end + 1 : end];
}

// Đọc một khung kết thúc ngay tại cursor (vị trí "before" neo)
function readBoxBefore(blocks, cursor, title, hasCss) {
  if (!isBoxSpacer(blocks[cursor - 1], hasCss)) return [cursor, cursor];
  let start = cursor - 1;
  while (isBoxFill(blocks[start - 1], hasCss)) start -= 1;
  if (!hasCss) {
    for (let i = start; i < cursor - 1; i += 1) {
      if (textOf(blocks[i]) === `BẢN NHÁP · ${title}`) return [i, cursor];
    }
    return [cursor, cursor];
  }
  return start < cursor - 1 && textOf(blocks[start]) === `BẢN NHÁP · ${title}` ? [start, cursor] : [cursor, cursor];
}

// Ô có dòng bộ đọc nháp bỏ qua (không lên tờ, không vào file tải về) thì phải cảnh báo trên khung
const WATCHED = { sec4d: "sec4dLines", sec4e: "sec4eLines" };

// Dòng có trong ô của nháp nhưng không có trong parsedDraft; so trên bản đã qua toWordSafeDraft và che PII
// (buildPreviewData.draftLines) để dòng được thêm "–" không bị báo nhầm, và chữ cảnh báo cũng là bản đã che
function findHiddenLines(mergedDraft) {
  const result = { sec4d: [], sec4e: [] };
  if (typeof mergedDraft !== "string") return result;
  const { draftLines, parsedDraft } = buildPreviewData({ mergedDraft });
  const tagged = listDraftLines(draftLines.join("\n"));
  for (const [key, field] of Object.entries(WATCHED)) {
    const shown = new Set((parsedDraft[field] ?? []).map((line) => line.trim()));
    result[key] = tagged
      .filter((item) => item.key === key && !item.isHeading)
      .map((item) => item.line.trim())
      .filter((line) => line !== "" && !/^─+$/.test(line) && !shown.has(line));
  }
  return result;
}

// Giống wholeCell của edit-regions.js: gắn hiddenLines và báo số dòng không in đủ ngay trên tiêu đề khung
function withHidden(item, hidden) {
  const lines = hidden[item.key];
  if (!lines || lines.length === 0) return item;
  return { ...item, title: `${item.title} · có ${lines.length} dòng không in đủ ra Word`, hiddenLines: lines };
}

// Gắn vùng bấm sửa cho các khối của tờ BADT; giữ luật cũ cho nháp thiếu tiêu đề, 4f/4g, Phụ lục A và lời dẫn xem trước
export function attachBadtEditRegions(blocks, mergedDraft) {
  const known = typeof mergedDraft === "string" ? extractEditableBlocksFromDraft(mergedDraft).blocks : null;
  const hasCss = blocks.some((b) => Boolean(b?.style?.fontSize || b?.style?.backgroundColor));
  const hidden = findHiddenLines(mergedDraft);
  const patches = [];

  for (const [paraId, where, items] of BADT_BOX_GROUPS) {
    const anchor = blocks.findIndex((block) => block.paraId === paraId);
    if (anchor < 0) continue;
    if (where === "before") {
      let cursor = anchor;
      const found = [];
      for (let i = items.length - 1; i >= 0; i -= 1) {
        const [key, title] = items[i];
        const [start, end] = readBoxBefore(blocks, cursor, title, hasCss);
        found.unshift(withHidden(region(key, title, blocks.slice(start, end)), hidden));
        cursor = start;
      }
      patches.push({ start: cursor, end: anchor, items: found });
    } else {
      let cursor = anchor + 1;
      const found = [];
      for (const [key, title] of items) {
        const [start, end] = readBoxAfter(blocks, cursor, title, hasCss);
        found.push(withHidden(region(key, title, blocks.slice(start, end)), hidden));
        cursor = end;
      }
      patches.push({ start: anchor + 1, end: cursor, items: found });
    }
  }

  const appendix = findAppendixA(blocks);
  if (appendix) patches.push({ start: appendix[0], end: appendix[1], items: [region("appendixA", "PHỤ LỤC A", blocks.slice(...appendix), { viewOnly: true })] });

  const out = [];
  let at = 0;
  for (const { start, end, items } of patches.sort((a, b) => a.start - b.start || a.end - b.end)) {
    out.push(...blocks.slice(at, start).map(toPreviewDisclaimer), ...items.flatMap((item) => usableRegion(item, known)));
    at = end;
  }
  return [...out, ...blocks.slice(at).map(toPreviewDisclaimer)];
}
