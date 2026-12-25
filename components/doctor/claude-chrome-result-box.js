"use client";

// Một ô nhận kết quả trong Khu vực cho Claude (dùng chung cho chữ viết tay, xét nghiệm và triệu chứng).
// Luôn hiển thị trên trang, có nút "Dùng kết quả" kèm aria-label riêng và hỏi xác nhận ghi đè ngay dưới ô.

import { CLAUDE_CHROME_APPLY_BUTTON_TEXT } from "@/lib/claude-chrome/constants";

export default function ClaudeChromeResultBox({
  id,
  label,
  ariaLabel,
  placeholder,
  value = "",
  disabled = false,
  disabledHint = "",
  statusMessage = "",
  errorMessage = "",
  confirmMessage = "",
  onChange,
  onApply,
  onConfirmReplace,
  onCancelReplace,
}) {
  const isReplacing = confirmMessage.includes("thay thế");

  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-line bg-page p-3">
      <label htmlFor={id} className="break-words text-sm font-bold text-ink">
        {label}
      </label>

      <textarea
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange?.(event.target.value)}
        placeholder={placeholder}
        className={`min-h-[132px] w-full resize-y rounded-lg border border-line p-2.5 text-sm leading-relaxed text-ink placeholder:text-muted focus:border-brand focus:outline-none ${
          disabled ? "cursor-not-allowed bg-page opacity-65" : "bg-paper"
        }`}
      />

      {disabledHint ? <p className="break-words text-sm text-muted">{disabledHint}</p> : null}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-label={ariaLabel}
          disabled={disabled}
          onClick={onApply}
          className={`min-h-11 w-full rounded-lg border px-3.5 py-2 text-sm font-semibold sm:w-auto ${
            disabled
              ? "cursor-not-allowed border-line bg-paper text-muted opacity-60"
              : "border-brand bg-brand text-paper hover:opacity-95"
          }`}
        >
          {CLAUDE_CHROME_APPLY_BUTTON_TEXT}
        </button>
      </div>

      {confirmMessage ? (
        <div
          role="region"
          aria-label={`Xác nhận trước khi ghi cho ${label}`}
          className="flex min-w-0 flex-col gap-2 rounded-lg border border-alert-line bg-alert-soft p-2.5 text-sm text-alert-ink"
        >
          <p className="break-words font-semibold">
            {confirmMessage}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={onConfirmReplace}
              className="min-h-11 rounded-lg border border-brand bg-brand px-3.5 py-2 text-sm font-semibold text-paper disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isReplacing ? "Thay thế" : "Đúng ca này"}
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={onCancelReplace}
              className="min-h-11 rounded-lg border border-line bg-paper px-3.5 py-2 text-sm font-semibold text-ink hover:border-brand disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isReplacing ? "Giữ cái cũ" : "Không dùng"}
            </button>
          </div>
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="break-words rounded-lg border border-alert-line bg-alert-soft px-2.5 py-2 text-sm leading-relaxed text-alert-ink"
        >
          {errorMessage}
        </div>
      ) : null}

      {statusMessage ? (
        <div
          role="status"
          className="break-words rounded-lg border border-line bg-ok-soft px-2.5 py-2 text-sm leading-relaxed text-ok-ink"
        >
          {statusMessage}
        </div>
      ) : null}
    </div>
  );
}
