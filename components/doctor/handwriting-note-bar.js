"use client";

// Thanh Lưu / Mở bản đã lưu / Xóa văn bản chữ viết tay của ca hiện tại (hiện dưới ô văn bản của khối 02).
// Nhận props: caseId, text, fileCount, provider, isLocked, isReading, onLoadText.

import { useHandwritingNote } from "@/hooks/use-handwriting-note";

const BUTTON_CLASS =
  "min-h-9 rounded-lg border border-line bg-paper px-3 text-xs font-semibold text-ink hover:border-brand disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-line";

// Định dạng mốc thời gian lưu theo giờ Việt Nam để bác sĩ biết bản lưu mới đến đâu
function formatSavedAt(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
}

// Hiển thị 3 nút thao tác và dòng trạng thái đã lưu
export default function HandwritingNoteBar({
  caseId,
  text,
  fileCount = 0,
  provider = "",
  isLocked = false,
  isReading = false,
  onLoadText,
}) {
  const note = useHandwritingNote({ caseId, onLoaded: onLoadText });
  const isDisabled = note.isBusy || isReading;
  const hasText = Boolean(text?.trim());

  return (
    <div className="mt-2.5 flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={BUTTON_CLASS}
          disabled={isDisabled || !hasText}
          onClick={() => note.save({ text, fileCount, provider })}
        >
          Lưu văn bản
        </button>
        <button
          type="button"
          className={BUTTON_CLASS}
          disabled={isDisabled || isLocked || !note.savedAt}
          onClick={note.open}
        >
          Mở bản đã lưu
        </button>
        <button
          type="button"
          className={BUTTON_CLASS}
          disabled={isDisabled || !note.savedAt}
          onClick={note.remove}
        >
          Xóa bản lưu
        </button>
      </div>
      <p role="status" className="break-words text-[11px] text-muted">
        {note.message ||
          (note.savedAt
            ? `Đã lưu lúc ${formatSavedAt(note.savedAt)} (chỉ văn bản, không lưu ảnh/PDF). Chỉ dùng dữ liệu giả hoặc đã che thông tin.`
            : "Chưa lưu. Chỉ lưu văn bản (không lưu ảnh/PDF), chỉ dùng dữ liệu giả hoặc đã che thông tin.")}
      </p>
    </div>
  );
}
