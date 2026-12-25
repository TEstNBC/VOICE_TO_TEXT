// Luật tự ghép theo từng ô của tờ mẫu Word: chỉ thay ô bác sĩ chưa sửa, không bao giờ ghi đè chữ bác sĩ đã sửa.
// sync = { base, ai, offers }:
//   base[key]   = bản tự ghép gần nhất bác sĩ đã nhận hoặc đã xem; ô đang giống base là ô chưa sửa
//   ai[key]     = chữ do AI gộp điền vào; lần gộp AI sau được thay, tự ghép thì không
//   offers[key] = { text, from: "auto" | "ai" | "claude" } bản mới đang chờ bác sĩ chọn

import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../merge/viet-y-editor-sync.js";

export const DRAFT_BLOCK_TITLES = {
  sec1: "Mục 1 · Thông tin cá nhân",
  sec2a: "Mục 2(a) · Nguyên nhân đến khám",
  sec2b: "Mục 2(b) · Đề nghị của bệnh nhân",
  sec2c: "Mục 2(c) · Bảng Stick",
  sec3: "Mục 3 · Xét nghiệm",
  sec4a: "Mục 4(a) · Áp huyết, nhịp tim, SpO2",
  sec4b: "Mục 4(b) · pH",
  sec4c: "Mục 4(c) · Glucose huyết",
  sec4d: "Mục 4(d) · Nhiệt lưu",
  sec4e: "Mục 4(e) · PI 8 kinh",
  sec4f: "Mục 4(f) · Tiêm chủng / F0",
  sec4fg: "Mục 4(g) · Tiền sử, ghi chú bác sĩ",
  sec5: "Mục 5 · Mạch lý",
  sec6: "Mục 6 · Định hướng điều trị",
  appendixA: "Phụ lục A · Chữ viết tay chưa chắc",
};
const BLOCK_KEYS = Object.keys(DRAFT_BLOCK_TITLES);

const blocksOf = (draft) => extractEditableBlocksFromDraft(draft).blocks;
const isBlank = (draft) => !String(draft ?? "").trim();

// Nháp có chữ nhưng thiếu tiêu đề mục: không biết ghép vào đâu nên phải dừng tự ghép
export function isDraftStructureBroken(draft) {
  if (isBlank(draft)) return false;
  const blocks = blocksOf(draft);
  return BLOCK_KEYS.some((key) => blocks[key] === undefined);
}

// Lấy nguyên bản tự ghép mới, bỏ mọi phần đã sửa (nháp trống hoặc bác sĩ chọn ghép lại từ đầu)
export function restartDraft(freshDraft) {
  return { draft: freshDraft, sync: { base: blocksOf(freshDraft), ai: {}, offers: {} } };
}

// Ghép bản mới từ nguồn vào nháp hiện có: ô chưa sửa thì cập nhật, ô đã sửa thì giữ và đưa bản mới vào offers
export function applyAutoDraft({ draft, sync, fresh }) {
  if (isBlank(draft)) return fresh.hasSources ? restartDraft(fresh.draft) : { draft, sync: null };
  if (isDraftStructureBroken(draft) || isDraftStructureBroken(fresh.draft)) return { draft, sync };

  const current = blocksOf(draft);
  const next = blocksOf(fresh.draft);
  // Nháp chưa có mốc so sánh (bác sĩ tự dán cả bản): coi mọi ô là đã sửa
  if (!sync) return { draft, sync: { base: next, ai: {}, offers: {} } };

  const base = { ...sync.base };
  const offers = { ...sync.offers };
  let nextDraft = draft;
  for (const key of BLOCK_KEYS) {
    if (current[key] === next[key] || current[key] === base[key]) {
      if (current[key] !== next[key]) nextDraft = replaceEditableBlockInDraft(nextDraft, key, next[key]);
      base[key] = next[key];
      if (offers[key]?.from !== "claude") delete offers[key];
    } else if (offers[key]?.from === "claude") {
      // Giữ đề xuất của Claude tới khi bác sĩ chọn dùng bản mới hoặc giữ bản hiện có
    } else if (next[key] !== base[key]) {
      offers[key] = { text: next[key], from: "auto" };
    } else if (offers[key]?.from === "auto") {
      delete offers[key]; // nguồn đã quay về như cũ
    }
  }
  // Đã xóa hết nguồn và nháp không còn chữ nào ngoài khung mẫu trống: trả nháp về trống
  if (!fresh.hasSources && nextDraft === fresh.draft && Object.keys(offers).length === 0) return { draft: "", sync: null };
  return { draft: nextDraft, sync: { ...sync, base, offers } };
}

// Nhận kết quả AI gộp. fresh là bản tự ghép từ đúng các nguồn đã gửi cho AI
export function applyAiDraft({ draft, sync, aiDraft, fresh }) {
  const base = blocksOf(fresh.draft);
  const aiBlocks = blocksOf(aiDraft);
  // Kết quả rỗng hoặc sai mẫu thì bỏ qua, không đụng nháp đang có
  if (isBlank(aiDraft) || isDraftStructureBroken(aiDraft)) return { draft, sync };
  if (isBlank(draft) || isDraftStructureBroken(draft)) {
    return { draft: aiDraft, sync: { base, ai: aiBlocks, offers: {} } };
  }

  const current = blocksOf(draft);
  const ai = {};
  const offers = {};
  let nextDraft = draft;
  for (const key of BLOCK_KEYS) {
    const isUntouched = current[key] === sync?.base[key] || current[key] === sync?.ai[key];
    if (isUntouched) {
      nextDraft = replaceEditableBlockInDraft(nextDraft, key, aiBlocks[key]);
      ai[key] = aiBlocks[key];
    } else if (aiBlocks[key] !== current[key] && aiBlocks[key] !== sync?.base[key]) {
      offers[key] = { text: aiBlocks[key], from: "ai" };
    }
  }
  return { draft: nextDraft, sync: { base, ai, offers } };
}

// Bác sĩ chọn "Dùng bản mới" (accept = true) hoặc "Giữ bản của tôi" cho một ô
export function resolveOffer({ draft, sync, key, accept }) {
  const offer = sync?.offers?.[key];
  if (!offer) return { draft, sync };
  const offers = { ...sync.offers };
  delete offers[key];
  const base = offer.from === "auto" ? { ...sync.base, [key]: offer.text } : sync.base;
  const ai = offer.from === "ai" && accept ? { ...sync.ai, [key]: offer.text } : sync.ai;
  return { draft: accept ? replaceEditableBlockInDraft(draft, key, offer.text) : draft, sync: { base, ai, offers } };
}
