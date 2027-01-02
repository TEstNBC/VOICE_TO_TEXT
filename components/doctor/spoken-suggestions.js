"use client";

// Khung đề xuất số đo nghe được từ lời nói, đặt ở đầu khối "Số đo" để bác sĩ xác nhận từng số riêng lẻ.
// Chỉ hiện khi hồ sơ chưa khóa và có ít nhất một đề xuất; đặt role="status" riêng ở dòng tiêu đề để không cướp tiêu điểm.

import { getSuggestionSignature } from "@/lib/measures/spoken-suggestions";

export default function SpokenSuggestions({ suggestions = [], isLocked = false, isRecording = false, onAccept, onDismiss }) {
  if (isLocked || !Array.isArray(suggestions) || suggestions.length === 0) return null;

  return (
    <div className="flex min-w-0 flex-col gap-2.5 rounded-lg border border-warn-line-strong bg-warn-soft p-3">
      <p role="status" className="text-sm font-semibold text-warn-ink">
        Số nghe được, chờ bác sĩ xác nhận
      </p>
      {isRecording ? (
        <p className="text-sm text-warn-ink">Dừng ghi âm để xác nhận số.</p>
      ) : null}
      <ul className="flex min-w-0 flex-col gap-2">
        {suggestions.map((item) => {
          const acceptLabel = item.current ? "Thay bằng số này" : "Dùng số này";
          // Ghép chữ ký số vào key để tạo lại nút khi số nghe được đổi lúc đang nói
          const signature = getSuggestionSignature(item);
          return (
            <li
              key={`${item.key}:${signature}`}
              className="flex min-w-0 flex-col gap-2 rounded-lg border border-warn-line bg-paper p-2.5"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="break-words text-sm leading-relaxed text-ink">
                  <span className="font-semibold">
                    {item.label}: {item.display}
                  </span>
                  {item.changedFrom ? (
                    <span className="text-muted"> (nói lại, trước đó {item.changedFrom})</span>
                  ) : null}
                </p>
                {item.current ? (
                  <p className="break-words text-sm text-muted">Ô đang có {item.current}</p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isRecording}
                  data-suggestion-action={item.key}
                  onClick={() => onAccept?.(item)}
                  aria-label={`${acceptLabel} cho ${item.label}`}
                  className="min-h-11 rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-paper transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {acceptLabel}
                </button>
                <button
                  type="button"
                  disabled={isRecording}
                  onClick={() => onDismiss?.(item)}
                  aria-label={`Bỏ qua ${item.label}`}
                  className="min-h-11 rounded-lg border border-line bg-paper px-3 py-2 text-sm font-semibold text-ink hover:border-brand disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-line"
                >
                  Bỏ qua
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
