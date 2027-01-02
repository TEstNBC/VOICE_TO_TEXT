// Sau khi AI gộp xong, đặt lại các ô 4a, 4d, 4e từ bản tự ghép có số đo để số bác sĩ nhập không bị mất.
// (Server không nhận số đo nên bản AI gộp trả về không có chúng.)

import { VIET_Y_PI_MERIDIANS, VIET_Y_THERMAL_ZONES } from "../merge/viet-y-extractor.js";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../merge/viet-y-editor-sync.js";
import { sanitizeWaveText } from "./apply-measures.js";
import { isBpPair } from "./ranges.js";

const val = (entry) => (entry && Number.isFinite(entry.value) ? entry.value : null);

// Trả danh sách mã mục ("sec4a", "sec4d", "sec4e") có số đo hợp lệ đã nhập
export function getMeasuredBlockKeys(measures) {
  if (!measures) return [];
  const keys = [];
  const has4a =
    ["left", "right"].some((side) => {
      const { sys, dia, hr } = measures.bp?.[side] ?? {};
      return isBpPair(val(sys), val(dia)) || val(hr) !== null;
    }) || val(measures.spo2) !== null;
  if (has4a) keys.push("sec4a");

  const has4d = VIET_Y_THERMAL_ZONES.some((zone) => val(measures.thermals?.[zone.key]) !== null);
  if (has4d) keys.push("sec4d");

  const has4e = VIET_Y_PI_MERIDIANS.some((meta) => {
    const m = measures.pi?.[meta.key];
    if (!m) return false;
    return [m.left?.pi, m.right?.pi, m.left?.pr, m.right?.pr].some((e) => val(e) !== null) || Boolean(sanitizeWaveText(m.wave));
  });
  if (has4e) keys.push("sec4e");

  return keys;
}

export function overlayMeasureBlocks(aiDraft, freshDraft, measures) {
  const keys = getMeasuredBlockKeys(measures);
  if (keys.length === 0 || !aiDraft?.trim()) return aiDraft;
  const fresh = extractEditableBlocksFromDraft(freshDraft).blocks;
  let next = aiDraft;
  for (const key of keys) {
    if (fresh[key] !== undefined) next = replaceEditableBlockInDraft(next, key, fresh[key]);
  }
  return next;
}
