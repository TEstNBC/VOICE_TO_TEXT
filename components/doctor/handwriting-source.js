"use client";

// Khối nguồn 02: Ghi chú viết tay (chọn nhiều ảnh JPG/PNG/WebP hoặc PDF, xác nhận che tên/SĐT, gọi OCR và ô sửa văn bản).
// Nhận props: caseId, fileItems, onRemoveFile, statusText, text, isReading, errorMessage, ocrMeta,
// isRedactedConfirmed, onToggleRedactedConfirmed, onFileChange, onReadHandwriting, onFillSample, onChangeText.

import { useRef } from "react";
import SourceCard from "@/components/ui/source-card";
import ModeBadge from "@/components/ui/mode-badge";
import HandwritingReviewHint from "./handwriting-review-hint";
import { NOTE_MAX_TEXT_LENGTH } from "@/lib/handwriting-notes/constants";

// Hiển thị khối chọn ảnh, trạng thái đọc chữ viết tay và vùng chỉnh sửa văn bản
export default function HandwritingSource({
  caseId,
  fileItems = [],
  statusText,
  text,
  isReading = false,
  isLocked = false,
  aiApiEnabled = false,
  errorMessage = "",
  ocrMeta = null,
  isRedactedConfirmed = false,
  onToggleRedactedConfirmed,
  onFileChange,
  onRemoveFile,
  onReadHandwriting,
  onFillSample,
  onChangeText,
  footer = null,
}) {
  const isDisabled = isReading || isLocked;
  const textareaRef = useRef(null);

  // Focus, quy đổi vị trí sang chỉ mục DOM của textarea (khi có \r\n), bôi đen và cuộn tới thẻ chưa chắc
  function handleJumpToMarker(item) {
    const el = textareaRef.current;
    if (!el || !item) return;
    const raw = String(text ?? "");
    const domValue = el.value ?? "";
    let domStart = item.startIndex;
    let domEnd = item.endIndex;
    if (raw.includes("\r\n") && !domValue.includes("\r")) {
      domStart -= (raw.slice(0, item.startIndex).match(/\r\n/g) ?? []).length;
      domEnd -= (raw.slice(0, item.endIndex).match(/\r\n/g) ?? []).length;
    }
    el.focus();
    el.setSelectionRange(domStart, domEnd);
    const ratio = domStart / Math.max(1, domValue.length);
    el.scrollTop = Math.max(0, ratio * el.scrollHeight - el.clientHeight / 3);
  }

  // Đọc đối tượng File từ input và đặt lại value để có thể chọn lại cùng một tệp
  function handleFileInputChange(event) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length > 0) {
      onFileChange?.(files);
    }
  }

  return (
    <SourceCard
      title="2 · Ghi chú viết tay"
      description={aiApiEnabled ? "Chụp hoặc chọn ảnh/PDF ghi chú (tối đa 5 tệp). Trích xuất chữ để bác sĩ rà soát." : "Chọn ảnh, tích xác nhận, rồi dùng Khu vực cho Claude ở cuối trang."}
      statusText={statusText}
      collapsible
      forceOpen={Boolean(errorMessage)}
    >
      <label
        className={`relative mt-3 block min-h-11 rounded-lg border border-dashed border-line bg-page p-3.5 text-center transition-colors ${
          isDisabled
            ? "cursor-not-allowed opacity-70"
            : "cursor-pointer focus-within:border-brand hover:border-brand"
        }`}
      >
        {/* Đổi key theo mã ca để reset input file sạch khi chuyển ca khám */}
        <input
          key={`handwriting-${caseId}`}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          multiple
          disabled={isDisabled}
          onChange={handleFileInputChange}
          className="sr-only"
        />
        <span className="block text-sm font-semibold text-ink">
          Chụp / chọn ảnh hoặc PDF ghi chú
        </span>
        <span className="mt-0.5 block break-words text-sm text-muted">
          JPG, PNG, WebP hoặc PDF · tối đa 5 tệp, mỗi tệp 5MB · chỉ lưu trên máy chủ khi bạn bấm Lưu tạm cho Claude
        </span>
      </label>

      {fileItems.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-1">
          {fileItems.map((item, index) => (
            <li
              key={`tep-${index}-${item.size}`}
              className="flex items-center justify-between gap-2 text-sm text-muted"
            >
              {/* Chỉ hiện nhãn trung tính "Tệp N · dung lượng", không hiện tên tệp gốc */}
              <span className="min-w-0 break-words">{item.label}</span>
              <button
                type="button"
                onClick={() => onRemoveFile?.(index)}
                disabled={isDisabled}
                aria-label={`Bỏ tệp ${index + 1}`}
                className="shrink-0 min-h-11 min-w-11 rounded border border-line px-3 font-semibold text-ink hover:border-brand disabled:cursor-not-allowed disabled:opacity-60"
              >
                Bỏ
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <label
        htmlFor={`handwriting-redacted-${caseId}`}
        className={`mt-2.5 flex min-h-11 items-start gap-2 rounded-lg border border-line bg-page px-2.5 py-2 text-sm leading-snug text-ink ${
          isDisabled ? "cursor-not-allowed opacity-70" : "cursor-pointer"
        }`}
      >
        <input
          id={`handwriting-redacted-${caseId}`}
          type="checkbox"
          checked={isRedactedConfirmed}
          disabled={isDisabled}
          onChange={(event) => onToggleRedactedConfirmed?.(event.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
        />
        <span className="min-w-0 break-words">
          Tôi xác nhận ảnh đã được che họ tên và số điện thoại bệnh nhân trước khi gửi.
        </span>
      </label>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {aiApiEnabled ? (
          <button
            type="button"
            onClick={onReadHandwriting}
            disabled={isDisabled}
            className={`min-h-11 rounded-lg border border-line bg-paper px-3 py-1.5 text-sm font-semibold ${isDisabled ? "cursor-not-allowed text-muted opacity-60" : "text-ink hover:border-brand"}`}
          >
            {isReading ? "Đang đọc chữ..." : "✦ Đọc chữ trong ảnh/PDF"}
          </button>
        ) : null}
        <button
          type="button"
          onClick={onFillSample}
          disabled={isDisabled}
          className={`min-h-11 rounded-lg border border-line bg-paper px-3 py-1.5 text-sm font-semibold ${isDisabled ? "cursor-not-allowed text-muted opacity-60" : "text-ink hover:border-brand"}`}
        >
          Điền mẫu
        </button>
        {ocrMeta ? <ModeBadge mode={ocrMeta.mode} label={`${ocrMeta.mode === "demo" ? "Chế độ Demo" : "Live"}${ocrMeta.provider ? ` · ${ocrMeta.provider}` : ""}`} /> : null}
      </div>

      {errorMessage ? (
        <div role="alert" className="mt-2.5 break-words rounded-lg border border-alert-line bg-alert-soft px-2.5 py-2 text-sm leading-relaxed text-alert-ink">
          {errorMessage}
        </div>
      ) : null}

      <div className="mt-3 flex min-w-0 flex-1 flex-col gap-1.5">
        <label htmlFor="handwriting-text" className="text-sm font-semibold text-muted">
          VĂN BẢN NHẬN DIỆN · CÓ THỂ SỬA
        </label>
        <textarea
          ref={textareaRef}
          id="handwriting-text"
          value={text}
          readOnly={isLocked}
          onChange={(event) => onChangeText(event.target.value)}
          placeholder="Văn bản nhận dạng từ ghi chú viết tay..."
          className={`min-h-[148px] w-full flex-1 resize-y rounded-lg border border-line p-2.5 text-base leading-relaxed text-ink placeholder:text-muted focus:border-brand focus:outline-none ${isLocked ? "bg-page" : "bg-paper"}`}
        />
        <HandwritingReviewHint text={text} maxChars={NOTE_MAX_TEXT_LENGTH} onSelectMarker={handleJumpToMarker} disabled={isReading} />
      </div>
      {footer}
    </SourceCard>
  );
}
