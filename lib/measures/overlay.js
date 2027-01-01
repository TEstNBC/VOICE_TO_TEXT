// Sau khi AI gộp xong, đặt lại các ô 4a, 4d, 4e từ bản tự ghép có số đo để số bác sĩ nhập không bị mất.
// (Server không nhận số đo nên bản AI gộp trả về không có chúng.)

import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../merge/viet-y-editor-sync.js";
import { hasAnyMeasure } from "./measures-state.js";

const MEASURE_BLOCKS = ["sec4a", "sec4d", "sec4e"];

export function overlayMeasureBlocks(aiDraft, freshDraft, measures) {
  if (!hasAnyMeasure(measures) || !aiDraft?.trim()) return aiDraft;
  const fresh = extractEditableBlocksFromDraft(freshDraft).blocks;
  let next = aiDraft;
  for (const key of MEASURE_BLOCKS) {
    if (fresh[key] !== undefined) next = replaceEditableBlockInDraft(next, key, fresh[key]);
  }
  return next;
}
