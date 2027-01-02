// Phiên gõ cho một ô số đo trên tờ Word: luôn ghi từ bản nháp lúc mở ô
// để mỗi phím không chồng lên kết quả phím trước, và kiểm tra nháp có giữ đủ chữ vừa gõ không.

import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../merge/viet-y-editor-sync.js";
import { writeMeasureCell } from "./measure-cells.js";
import { cleanTypedValue, splitTempValue } from "./measure-line.js";

// Coi "36.5", "36,5" và "36,5°C" là một để so sánh chữ vừa gõ với chữ nháp đã lưu
function normalizeTyped(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s*°\s*C$/i, "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\./g, ",")
    .toLowerCase();
}

// Khởi tạo phiên gõ khi mở ô: lưu bản nháp gốc (base) và bản nháp sau lần ghi gần nhất (last)
export function startCellTyping(draft) {
  const text = String(draft ?? "");
  return { base: text, last: text };
}

// Tính bản nháp gốc mới khi nháp hiện tại đã bị nguồn khác đổi ngoài phiên gõ
function resolveBase(session, draft, blockKey) {
  if (draft === session.last) return session.base;
  if (!blockKey) return draft;
  const draftBlock = extractEditableBlocksFromDraft(draft).blocks[blockKey];
  const lastBlock = extractEditableBlocksFromDraft(session.last).blocks[blockKey];
  const baseBlock = extractEditableBlocksFromDraft(session.base).blocks[blockKey];
  if (draftBlock !== undefined && draftBlock === lastBlock && baseBlock !== undefined) {
    return replaceEditableBlockInDraft(draft, blockKey, baseBlock);
  }
  return draft;
}

// Ghi chữ mới của ô từ bản nháp gốc; trả về phiên mới (không sửa session cũ) và nháp mới
export function typeCell(session, draft, cell, text) {
  const currentDraft = String(draft ?? "");
  const current = session ?? startCellTyping(currentDraft);
  const base = resolveBase(current, currentDraft, cell?.blockKey);
  const nextDraft = writeMeasureCell(base, cell, text);
  return { session: { base, last: nextDraft }, nextDraft };
}

// Kiểm tra nháp có giữ đủ chữ bác sĩ vừa gõ hay không (ô 4d chỉ hiện ý đầu, phần sau vẫn nằm trong nháp)
export function isTypedKept(cell, text, stored) {
  // Mới mở ô chưa gõ gì thì chữ trong ô bằng đúng chữ nháp đang giữ, không báo đỏ
  if (text === stored) return true;
  const cleaned = cleanTypedValue(text, cell?.field);
  if (normalizeTyped(text) !== normalizeTyped(cleaned)) return false;
  const expected = cell?.blockKey === "sec4d" ? splitTempValue(cleaned).head : cleaned;
  return normalizeTyped(expected) === normalizeTyped(stored);
}
