"use client";

// Thông báo "Nguồn đã đổi" cho một ô nháp bác sĩ đã sửa: cho xem bản mới và chọn dùng hoặc giữ.

import { DRAFT_BLOCK_TITLES } from "@/lib/auto-draft/draft-sync";

// Hộp chọn cho một ô
export default function DraftOffer({ blockKey, offer, disabled = false, onResolve }) {
  if (!offer) return null;
  const title = DRAFT_BLOCK_TITLES[blockKey];
  const buttonClass = "min-h-11 rounded-lg border px-3 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60";
  return (
    <div role="group" aria-label={`Bản mới cho ${title}`} className="mt-2 min-w-0 rounded-lg border border-warn-line-strong bg-warn-soft p-3 text-sm text-warn-ink">
      <p className="font-bold">{offer.from === "claude" ? "Claude có bản khác" : offer.from === "ai" ? "AI có bản khác" : "Nguồn đã đổi"} · {title}</p>
      <p className="mt-0.5">Hệ thống đang giữ chữ hiện có trong ô. Bản mới:</p>
      <p className="mt-1.5 max-h-48 overflow-y-auto whitespace-pre-wrap break-words rounded border border-warn-line-strong bg-paper p-2 text-base leading-relaxed text-ink">
        {offer.text.trim() || "(để trống)"}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" disabled={disabled} onClick={() => onResolve(blockKey, true)} className={`${buttonClass} border-brand bg-brand text-paper`}>
          Dùng bản mới
        </button>
        <button type="button" disabled={disabled} onClick={() => onResolve(blockKey, false)} className={`${buttonClass} border-line bg-paper text-ink hover:border-brand`}>
          Giữ bản của tôi
        </button>
      </div>
    </div>
  );
}

// Danh sách mọi ô đang chờ chọn, dùng ở chế độ Văn bản thuần
export function DraftOfferList({ offers = {}, disabled = false, onResolve }) {
  return Object.entries(offers).map(([key, offer]) => (
    <DraftOffer key={key} blockKey={key} offer={offer} disabled={disabled} onResolve={onResolve} />
  ));
}
