// Lập kế hoạch ghép từng ô bản nháp từ Claude vào bản nháp HSBA hiện có trên trình duyệt.
// Khi nháp đang trống thì chạy applyAutoDraft trước để không mất ghi chú 4(g); mọi đề xuất từ Claude mang from: "claude".

import { applyAiDraft, applyAutoDraft, isDraftStructureBroken } from "../auto-draft/draft-sync.js";
import { composeVietYDraft } from "../merge/viet-y-draft-composer.js";
import { extractEditableBlocksFromDraft } from "../merge/viet-y-editor-sync.js";

function hasPendingOffers(sync) {
  return Boolean(sync?.offers && Object.keys(sync.offers).length > 0);
}

function resolveFreshInput(fresh, skeletonText) {
  if (fresh && typeof fresh === "object" && typeof fresh.draft === "string") {
    const hasSources =
      typeof fresh.hasSources === "boolean"
        ? fresh.hasSources
        : Boolean(fresh.draft.trim() && fresh.draft !== skeletonText);
    return { ...fresh, hasSources };
  }
  const freshDraft = typeof fresh === "string" && fresh.trim() ? fresh : skeletonText;
  return { draft: freshDraft, hasSources: freshDraft !== skeletonText };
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
  const resolvedFresh = resolveFreshInput(fresh, skeletonText);

  // Nháp đang trống nhưng đã có nguồn trên trang (ví dụ ghi chú 4g của bác sĩ): tự ghép nguồn trước rồi mới ghép Claude
  const seeded = !currentDraft.trim()
    ? applyAutoDraft({ draft: currentDraft, sync: currentSync, fresh: resolvedFresh })
    : { draft: currentDraft, sync: currentSync };

  const merged = applyAiDraft({
    draft: seeded.draft,
    sync: { base: skeletonBlocks, ai: {}, offers: {} },
    aiDraft: incoming,
    fresh: resolvedFresh,
  });

  const claudeOffers = Object.fromEntries(
    Object.entries(merged.sync?.offers ?? {}).map(([key, offer]) => [key, { ...offer, from: "claude" }])
  );
  const next = {
    draft: merged.draft,
    sync: merged.sync ? { ...merged.sync, offers: claudeOffers } : merged.sync,
  };

  return { result: "applied", next };
}
