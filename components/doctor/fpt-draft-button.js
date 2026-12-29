"use client";

// Nút "Soạn nháp bằng FPT (thử)" trong Khu vực cho Claude. Chỉ được gắn khi cờ FPT_DRAFT_ENABLED bật.
// Bị khóa khi ca đã khóa, đang ghi âm hoặc đang đọc nguồn; bản nháp mới hiện ở tab "Nháp từ Claude".

import { useFptDraft } from "@/hooks/use-fpt-draft";

export const FPT_DRAFT_NOTICE = "Thử nghiệm: chỉ dữ liệu giả, nháp do FPT soạn, bác sĩ rà soát kỹ.";

export default function FptDraftButton({ caseId, isLocked = false, isSourceBusy = false, isRecordingBusy = false }) {
  const { isComposing, errorMessage, successMessage, compose } = useFptDraft({ caseId });
  const blocked = isLocked || isSourceBusy || isRecordingBusy;
  const disabled = blocked || isComposing;
  const hint = isLocked
    ? "Ca đã khóa, không soạn thêm nháp."
    : isRecordingBusy
      ? "Đang ghi âm, hãy dừng ghi âm trước khi soạn nháp."
      : isSourceBusy
        ? "Đang đọc nguồn, hãy chờ xong rồi soạn nháp."
        : "";

  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-line bg-page p-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disabled}
          aria-busy={isComposing}
          onClick={compose}
          className={`min-h-11 w-full rounded-lg border px-3.5 py-2 text-sm font-semibold sm:w-auto ${
            disabled
              ? "cursor-not-allowed border-line bg-paper text-muted opacity-60"
              : "border-brand bg-brand text-paper hover:opacity-95"
          }`}
        >
          {isComposing ? "Đang soạn nháp bằng FPT..." : "Soạn nháp bằng FPT (thử)"}
        </button>
        {hint ? <span className="break-words text-sm text-muted">{hint}</span> : null}
      </div>
      <p className="break-words text-sm text-muted">{FPT_DRAFT_NOTICE}</p>
      {errorMessage ? (
        <p role="alert" className="break-words text-sm font-semibold text-alert-ink">{errorMessage}</p>
      ) : null}
      {successMessage ? (
        <p role="status" className="break-words text-sm font-semibold text-brand-ink">{successMessage}</p>
      ) : null}
    </div>
  );
}
