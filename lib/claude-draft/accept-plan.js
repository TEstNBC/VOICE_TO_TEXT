// Lập kế hoạch ghép từng ô bản nháp từ Claude vào bản nháp HSBA hiện có trên trình duyệt.
// Khi nháp đang trống thì chạy applyAutoDraft trước để không mất ghi chú 4(g); mọi đề xuất từ Claude mang from: "claude".

import { applyAiDraft, applyAutoDraft, isDraftStructureBroken } from "../auto-draft/draft-sync.js";
import { getMeasuredBlockKeys } from "../measures/overlay.js";
import { composeVietYDraft } from "../merge/viet-y-draft-composer.js";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../merge/viet-y-editor-sync.js";

// Bỏ khoảng trắng cuối từng dòng để bản Claude chỉ khác dấu cách với khung mẫu không sinh đề xuất trống
const trimLineEnds = (text) => String(text ?? "").replace(/\r\n/g, "\n").replace(/[ \t]+$/gm, "");

// Chuẩn hóa các ô đang là khung mẫu trống nhưng có dấu cách cuối dòng (do bác sĩ dán vào) để applyAiDraft nhận đúng là ô trống;
// mọi ô bác sĩ đã sửa chữ được giữ nguyên hoàn toàn
function normalizeUntouchedSkeletonBlocks(draft, skeletonBlocks) {
  if (!draft.trim() || isDraftStructureBroken(draft)) return draft;
  const currentBlocks = extractEditableBlocksFromDraft(draft).blocks;
  let nextDraft = draft;
  for (const [key, skelBlock] of Object.entries(skeletonBlocks)) {
    const rawBlock = currentBlocks[key];
    if (rawBlock === undefined || rawBlock === skelBlock) continue;
    const trimmedRaw = trimLineEnds(rawBlock);
    const trimmedSkel = trimLineEnds(skelBlock);
    if (trimmedRaw === trimmedSkel) {
      nextDraft = replaceEditableBlockInDraft(nextDraft, key, skelBlock);
    } else if (trimmedRaw === `${trimmedSkel}\n` && /\n[ \t]+$/.test(rawBlock)) {
      // Dòng trống ngăn giữa hai mục lớn bị thêm dấu cách nên không tách làm dòng ngăn;
      // chỉ khôi phục khi sau khi thay khối đọc lại khớp đúng khung mẫu
      const candidate = replaceEditableBlockInDraft(nextDraft, key, `${skelBlock}\n`);
      if (extractEditableBlocksFromDraft(candidate).blocks[key] === skelBlock) {
        nextDraft = candidate;
      }
    }
  }
  return nextDraft;
}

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
  measures = null,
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

  const isBrokenDraft = isDraftStructureBroken(currentDraft);
  if (isBrokenDraft && !allowReplace) {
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

  const draftForAi = normalizeUntouchedSkeletonBlocks(seeded.draft, skeletonBlocks);
  const merged = applyAiDraft({
    draft: draftForAi,
    sync: { base: skeletonBlocks, ai: {}, offers: {} },
    aiDraft: incoming,
    fresh: resolvedFresh,
  });

  const claudeOffers = Object.fromEntries(
    Object.entries(merged.sync?.offers ?? {})
      .filter(([key, offer]) => trimLineEnds(offer.text) !== trimLineEnds(skeletonBlocks[key]))
      .map(([key, offer]) => [key, { ...offer, from: "claude" }])
  );
  let nextDraft = merged.draft;
  let nextAi = merged.sync?.ai;

  // Giữ nguyên các mục đã có số đo nếu planClaudeDraft vừa lấy bản Claude thay vào (nháp mất cấu trúc hoặc ô đang là khung trống);
  // mục bác sĩ đã tự sửa chữ không nằm trong nextAi nên giữ nguyên luật hiện có
  const measuredKeys = getMeasuredBlockKeys(measures);
  if (measuredKeys.length > 0 && nextAi) {
    const freshBlocks = extractEditableBlocksFromDraft(resolvedFresh.draft).blocks;
    const claudeBlocks = extractEditableBlocksFromDraft(incoming).blocks;
    nextAi = { ...nextAi };
    for (const key of measuredKeys) {
      if (!Object.hasOwn(nextAi, key)) continue;
      const freshBlock = freshBlocks[key];
      const claudeBlock = claudeBlocks[key];
      if (freshBlock === undefined || claudeBlock === freshBlock) continue;
      nextDraft = replaceEditableBlockInDraft(nextDraft, key, freshBlock);
      delete nextAi[key];
      if (
        claudeBlock !== undefined &&
        trimLineEnds(claudeBlock) !== trimLineEnds(skeletonBlocks[key]) &&
        trimLineEnds(claudeBlock) !== trimLineEnds(freshBlock)
      ) {
        claudeOffers[key] = { text: claudeBlock, from: "claude" };
      }
    }
  }

  const next = {
    draft: nextDraft,
    sync: merged.sync ? { ...merged.sync, ai: nextAi, offers: claudeOffers } : merged.sync,
  };

  return { result: "applied", next };
}
