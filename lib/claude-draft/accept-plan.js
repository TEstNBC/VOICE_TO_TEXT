// Lập kế hoạch ghép từng ô bản nháp từ Claude vào bản nháp HSBA hiện có trên trình duyệt.
// Dùng các ô của khung trống làm mốc base khi gọi applyAiDraft để chỉ điền ô trống; mọi ô đã có chữ (kể cả ô tự ghép và ghi chú 4g) đều được giữ nguyên và đưa bản khác của Claude sang offers.

import { applyAiDraft, isDraftStructureBroken } from "../auto-draft/draft-sync.js";
import { composeVietYDraft } from "../merge/viet-y-draft-composer.js";
import { extractEditableBlocksFromDraft } from "../merge/viet-y-editor-sync.js";

function hasPendingOffers(sync) {
  return Boolean(sync?.offers && Object.keys(sync.offers).length > 0);
}

// Kiểm tra điều kiện và tính trạng thái nháp kế tiếp; trả { result, next } với result thuộc invalid | pending | needs_confirm | applied
export function planClaudeDraft({
  draft = "",
  sync = null,
  fresh = null,
  skeleton = "",
  claudeText = "",
  allowReplace = false,
} = {}) {
  const currentDraft = typeof draft === "string" ? draft : "";
  const currentSync = sync ?? null;
  const incoming = typeof claudeText === "string" ? claudeText : "";
  const unchanged = { draft: currentDraft, sync: currentSync };

  if (!incoming.trim() || isDraftStructureBroken(incoming)) {
    return { result: "invalid", next: unchanged };
  }

  if (hasPendingOffers(currentSync)) {
    return { result: "pending", next: unchanged };
  }

  if (isDraftStructureBroken(currentDraft) && !allowReplace) {
    return { result: "needs_confirm", next: unchanged };
  }

  const skeletonText =
    typeof skeleton === "string" && skeleton.trim() && !isDraftStructureBroken(skeleton)
      ? skeleton
      : composeVietYDraft({});
  const skeletonBlocks = extractEditableBlocksFromDraft(skeletonText).blocks;
  const resolvedFresh =
    fresh && typeof fresh === "object" && typeof fresh.draft === "string"
      ? fresh
      : { draft: typeof fresh === "string" && fresh.trim() ? fresh : skeletonText, hasSources: false };

  const next = applyAiDraft({
    draft: currentDraft,
    sync: { base: skeletonBlocks, ai: {}, offers: {} },
    aiDraft: incoming,
    fresh: resolvedFresh,
  });

  return { result: "applied", next };
}
