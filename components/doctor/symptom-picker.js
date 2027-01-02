"use client";

// Khối nút "Tìm triệu chứng" và danh sách tích chọn triệu chứng kèm câu gốc dưới ô lời trao đổi.
// Tương thích màn hình 360px, vùng chạm >= 44px (min-h-11), chữ từ text-sm trở lên và chỉ dùng token màu @theme.

import ModeBadge from "@/components/ui/mode-badge";
import { isSymptomsStale } from "@/lib/symptoms/symptom-selection";

// Hiển thị nút lọc triệu chứng, cảnh báo khi lời trao đổi đã sửa và danh sách ô tích chọn từng dòng
export default function SymptomPicker({
  speechText = "",
  symptoms = null,
  isRecordingBusy = false,
  isExtracting = false,
  isLocked = false,
  aiApiEnabled = false,
  errorMessage = "",
  emptyMessage = "",
  onFindSymptoms,
  onToggleItem,
}) {
  const hasText = Boolean(speechText?.trim());
  const isButtonDisabled = !hasText || isRecordingBusy || isExtracting || isLocked;
  const isToggleDisabled = isExtracting || isLocked;
  const items = Array.isArray(symptoms?.items) ? symptoms.items : [];
  const keptCount = items.filter((item) => item.keep).length;
  const isStale = isSymptomsStale({ symptoms, speechText });

  // Không có nút API và chưa có gì để hiện thì không chiếm chỗ
  if (!aiApiEnabled && !items.length && !errorMessage && !emptyMessage) return null;

  return (
    <div className="mt-2.5 flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {aiApiEnabled ? (
            <button
              type="button"
              disabled={isButtonDisabled}
              onClick={() => onFindSymptoms?.(speechText)}
              className={`min-h-11 rounded-lg border border-line bg-paper px-3 py-2 text-sm font-semibold ${
                isButtonDisabled
                  ? "cursor-not-allowed text-muted opacity-60"
                  : "text-ink hover:border-brand"
              }`}
            >
              {isExtracting ? "Đang tìm triệu chứng..." : "Tìm triệu chứng"}
            </button>
          ) : null}
          {symptoms?.mode === "demo" ? <ModeBadge mode="demo" label="Demo" /> : null}
        </div>

        {items.length > 0 ? (
          <p className="text-sm font-semibold text-muted">
            Giữ {keptCount}/{items.length} triệu chứng
          </p>
        ) : null}
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="break-words rounded-lg border border-alert-line bg-alert-soft px-2.5 py-2 text-sm leading-relaxed text-alert-ink"
        >
          {errorMessage}
        </div>
      ) : null}

      {emptyMessage && items.length === 0 ? (
        <p role="status" className="break-words rounded-lg border border-line bg-page px-2.5 py-2 text-sm text-muted">
          {emptyMessage}
        </p>
      ) : null}

      {isStale ? (
        <div
          role="status"
          className="break-words rounded-lg border border-alert-line bg-alert-soft px-2.5 py-2 text-sm leading-relaxed text-alert-ink"
        >
          {aiApiEnabled
            ? "Lời trao đổi đã thay đổi. Nháp đang dùng lại toàn bộ câu nói; bấm Tìm triệu chứng để lọc lại."
            : "Lời trao đổi đã thay đổi. Nháp đang dùng lại toàn bộ câu nói; dùng Khu vực cho Claude để lọc lại."}
        </div>
      ) : null}

      {items.length > 0 && !isStale ? (
        <p className="break-words text-sm text-muted">Chỉ dòng được tích mới vào Mục 2(a) của hồ sơ.</p>
      ) : null}

      {items.length > 0 ? (
        <ul
          className={`flex min-w-0 flex-col gap-1.5 ${isStale ? "opacity-55" : ""}`}
          aria-label="Danh sách triệu chứng trích xuất"
        >
          {items.map((item) => (
            <li key={item.id} className="min-w-0 rounded-lg border border-line bg-page">
              <label
                className={`flex min-h-11 min-w-0 items-start gap-2.5 px-2.5 py-2 ${
                  isToggleDisabled ? "cursor-not-allowed opacity-70" : "cursor-pointer"
                }`}
              >
                <input
                  type="checkbox"
                  checked={Boolean(item.keep)}
                  disabled={isToggleDisabled}
                  onChange={() => onToggleItem?.(item.id)}
                  className="mt-0.5 size-5 shrink-0 accent-brand"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="break-words text-sm font-semibold text-ink">{item.text}</span>
                    {!item.certain ? (
                      <span className="inline-flex items-center rounded-full border border-alert-line bg-alert-soft px-2 py-0.5 text-sm font-semibold text-alert-ink">
                        Chưa rõ
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 break-words text-sm text-muted">
                    &quot;{item.quote}&quot;
                  </p>
                </div>
              </label>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
