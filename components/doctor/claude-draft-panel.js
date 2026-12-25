"use client";

// Khung xem và đưa bản nháp từ Claude vào bản nháp HSBA hiện tại.
// Luôn gắn key={draft.id} ở nơi gọi để tự đặt lại trạng thái xác nhận khi có bản nháp mới.

import { useState } from "react";
import { splitUncertainParts } from "@/lib/claude-draft/client";
import { formatExpiry } from "@/lib/temp-sources/source-summary";

const BTN_PRIMARY =
  "min-h-11 w-full sm:w-auto rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-ink disabled:cursor-not-allowed disabled:opacity-60";
const BTN_SECONDARY =
  "min-h-11 w-full sm:w-auto rounded-lg border border-line bg-paper px-4 py-2 text-sm font-semibold text-ink hover:border-brand disabled:cursor-not-allowed disabled:opacity-60";
const BTN_DANGER =
  "min-h-11 w-full sm:w-auto rounded-lg border border-alert-line bg-alert-soft px-4 py-2 text-sm font-semibold text-alert-ink hover:border-danger disabled:cursor-not-allowed disabled:opacity-60";

export default function ClaudeDraftPanel({
  caseId,
  draft,
  busy = "",
  isLocked = false,
  isSourceBusy = false,
  isBusyMerging = false,
  onAcceptClaudeDraft,
  onMarkReceived,
  onDiscard,
}) {
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [actionStatus, setActionStatus] = useState("");

  if (!draft) return null;

  // Khi ca bị khoá, đang ghi âm/OCR hoặc đang gộp: tắt nút đưa vào nhưng vẫn cho bấm Bỏ
  const disableAccept = isLocked || isSourceBusy || isBusyMerging || Boolean(busy);
  const disableDiscard = Boolean(busy);
  const expiryText = formatExpiry(draft.expiresAt);
  const isReceived = draft.status === "da_nhan";
  const alerts = Array.isArray(draft.canhBao) ? draft.canhBao : [];
  const uncertainItems = Array.isArray(draft.choChuaChac) ? draft.choChuaChac : [];
  const draftParts = splitUncertainParts(draft.banNhap || "");

  // Kiểm tra điều kiện ghép từng ô; chỉ gọi PATCH da_nhan khi ghép thành công
  async function handleAccept(allowReplace = false) {
    if (disableAccept) return;
    setActionStatus("");
    const result = onAcceptClaudeDraft?.(caseId, draft.banNhap, { allowReplace });
    if (result === "applied") {
      setConfirmReplace(false);
      await onMarkReceived?.();
      return;
    }
    if (result === "needs_confirm") {
      setConfirmReplace(true);
      return;
    }
    if (result === "pending" || result === "invalid" || result === "locked") {
      setActionStatus(result);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-lg border border-brand-soft-line bg-page p-3 sm:p-4">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words text-sm font-semibold text-ink">
            Mã ca: {caseId}{expiryText ? ` · Tự xoá lúc ${expiryText}` : ""}
          </p>
          {isReceived ? (
            <p className="mt-0.5 text-sm font-semibold text-ok-ink">Đã đưa vào bản nháp.</p>
          ) : null}
        </div>
      </div>

      <p className="break-words text-sm leading-relaxed text-muted">
        Ô trống sẽ được điền. Ô đã có chữ được giữ nguyên, bản của Claude hiện bên cạnh để bạn chọn.
      </p>

      {alerts.length > 0 ? (
        <div role="alert" className="min-w-0 rounded-lg border border-alert-line bg-alert-soft p-3 text-sm text-alert-ink">
          <p className="font-semibold">Cảnh báo an toàn:</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {alerts.map((item, index) => (
              <li key={index} className="break-words">{item}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {uncertainItems.length > 0 ? (
        <div className="min-w-0 rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-sm text-amber-950">
          <p className="font-semibold">Chỗ chưa chắc cần đối chiếu ({uncertainItems.length}):</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {uncertainItems.map((item, index) => (
              <li key={index} className="break-words">{item}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disableAccept}
          onClick={() => handleAccept(false)}
          className={BTN_PRIMARY}
        >
          {busy === "marking" ? "Đang ghi trạng thái..." : isReceived ? "Đưa vào lần nữa" : "Đưa vào bản nháp"}
        </button>
        <button
          type="button"
          disabled={disableDiscard}
          onClick={() => {
            setConfirmReplace(false);
            setConfirmDiscard(true);
          }}
          className={BTN_SECONDARY}
        >
          {busy === "deleting" ? "Đang xoá..." : "Bỏ"}
        </button>
      </div>

      {confirmReplace ? (
        <div role="alert" className="min-w-0 rounded-lg border border-alert-line bg-alert-soft p-3 text-sm text-alert-ink">
          <p className="break-words leading-relaxed">
            Bản nháp hiện có thiếu tiêu đề mục nên không ghép từng ô được. Tiếp tục sẽ thay toàn bộ chữ hiện có.
          </p>
          <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
            <button type="button" disabled={disableAccept} onClick={() => handleAccept(true)} className={BTN_DANGER}>
              Thay toàn bộ
            </button>
            <button type="button" onClick={() => setConfirmReplace(false)} className={BTN_SECONDARY}>
              Giữ bản hiện có
            </button>
          </div>
        </div>
      ) : null}

      {confirmDiscard ? (
        <div role="alert" className="min-w-0 rounded-lg border border-alert-line bg-alert-soft p-3 text-sm text-alert-ink">
          <p className="break-words leading-relaxed">Xoá hẳn bản nháp này khỏi máy chủ?</p>
          <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={disableDiscard}
              onClick={() => {
                setConfirmDiscard(false);
                onDiscard?.();
              }}
              className={BTN_DANGER}
            >
              Xoá hẳn
            </button>
            <button type="button" disabled={disableDiscard} onClick={() => setConfirmDiscard(false)} className={BTN_SECONDARY}>
              Giữ lại
            </button>
          </div>
        </div>
      ) : null}

      {actionStatus === "pending" ? (
        <p role="status" className="break-words rounded-lg border border-alert-line bg-alert-soft px-3 py-2 text-sm text-alert-ink">
          Còn ô đang chờ chọn bản mới. Hãy chọn xong rồi đưa nháp Claude vào.
        </p>
      ) : null}
      {actionStatus === "invalid" ? (
        <p role="status" className="break-words rounded-lg border border-alert-line bg-alert-soft px-3 py-2 text-sm text-alert-ink">
          Bản nháp từ Claude sai mẫu nên chưa đưa vào.
        </p>
      ) : null}
      {actionStatus === "locked" ? (
        <p role="status" className="break-words rounded-lg border border-alert-line bg-alert-soft px-3 py-2 text-sm text-alert-ink">
          Hồ sơ đang khoá, không thể đưa bản nháp vào.
        </p>
      ) : null}

      <div className="min-w-0 whitespace-pre-wrap break-words rounded-lg border border-line bg-paper p-3 text-sm leading-relaxed text-ink">
        {draftParts.map((part, index) =>
          part?.uncertain || part?.isUncertain ? (
            <mark key={index} className="rounded bg-amber-200 px-0.5 text-ink">
              {part.text}
            </mark>
          ) : (
            <span key={index}>{typeof part === "string" ? part : part?.text ?? ""}</span>
          )
        )}
      </div>
    </div>
  );
}
