"use client";

// Khối nguồn 02: Ghi chú viết tay (chọn ảnh JPG/PNG/WebP, xác nhận che tên/SĐT, gọi OCR và ô sửa văn bản).
// Nhận props: caseId, fileName, statusText, text, isReading, errorMessage, ocrMeta,
// isRedactedConfirmed, onToggleRedactedConfirmed, onFileChange, onReadHandwriting, onFillSample, onChangeText.

import SourceCard from "@/components/ui/source-card";

// Hiển thị khối chọn ảnh, trạng thái đọc chữ viết tay và vùng chỉnh sửa văn bản
export default function HandwritingSource({
  caseId,
  fileName,
  statusText,
  text,
  isReading = false,
  isLocked = false,
  errorMessage = "",
  ocrMeta = null,
  isRedactedConfirmed = false,
  onToggleRedactedConfirmed,
  onFileChange,
  onReadHandwriting,
  onFillSample,
  onChangeText,
}) {
  const isDisabled = isReading || isLocked;
  // Đọc đối tượng File từ input và đặt lại value để có thể chọn lại cùng một tệp
  function handleFileInputChange(event) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (file) {
      onFileChange?.(file);
    }
  }

  return (
    <SourceCard
      title="02 · Ghi chú viết tay"
      description="Chụp hoặc chọn ảnh ghi chú. Trích xuất chữ để bác sĩ rà soát."
      statusText={statusText}
    >
      <label
        className={`relative mt-3 block rounded-lg border border-dashed border-line bg-page p-3.5 text-center transition-colors ${
          isDisabled
            ? "cursor-not-allowed opacity-70"
            : "cursor-pointer focus-within:border-brand hover:border-brand"
        }`}
      >
        {/* Đổi key theo mã ca để reset input file sạch khi chuyển ca khám */}
        <input
          key={`handwriting-${caseId}`}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={isDisabled}
          onChange={handleFileInputChange}
          className="sr-only"
        />
        <span className="block text-xs font-semibold text-ink">
          Chụp / chọn ảnh ghi chú
        </span>
        <span className="mt-0.5 block break-words text-[11px] text-muted">
          Hỗ trợ JPG, PNG, WebP (tối đa 5MB), không lưu ảnh trên máy chủ
        </span>
      </label>

      {fileName ? (
        <p className="mt-2 break-all text-[11px] text-muted">
          Tệp đã chọn: {fileName}
        </p>
      ) : null}

      <label
        htmlFor={`handwriting-redacted-${caseId}`}
        className={`mt-2.5 flex items-start gap-2 rounded-lg border border-line bg-page px-2.5 py-2 text-xs leading-snug text-ink ${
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
        <button
          type="button"
          onClick={onReadHandwriting}
          disabled={isDisabled}
          className={`rounded-lg border border-line bg-paper px-3 py-1.5 text-xs font-semibold ${
            isDisabled
              ? "cursor-not-allowed text-muted opacity-60"
              : "text-ink hover:border-brand"
          }`}
        >
          {isReading ? "Đang đọc chữ..." : "✦ Đọc chữ trong ảnh"}
        </button>
        <button
          type="button"
          onClick={onFillSample}
          disabled={isDisabled}
          className={`rounded-lg border border-line bg-paper px-3 py-1.5 text-xs font-semibold ${
            isDisabled
              ? "cursor-not-allowed text-muted opacity-60"
              : "text-ink hover:border-brand"
          }`}
        >
          Điền mẫu
        </button>
        {ocrMeta ? (
          <span
            className={`inline-flex max-w-full items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              ocrMeta.mode === "demo"
                ? "border border-brand-soft-line bg-brand-soft text-brand-ink"
                : "bg-ok-soft text-ok-ink"
            }`}
          >
            {ocrMeta.mode === "demo"
              ? `Chế độ Demo${ocrMeta.provider ? ` · ${ocrMeta.provider}` : ""}`
              : `Live${ocrMeta.provider ? ` · ${ocrMeta.provider}` : ""}`}
          </span>
        ) : null}
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="mt-2.5 break-words rounded-lg border border-alert-line bg-alert-soft px-2.5 py-2 text-xs leading-relaxed text-alert-ink"
        >
          {errorMessage}
        </div>
      ) : null}

      <div className="mt-3 flex min-w-0 flex-1 flex-col gap-1.5">
        <label
          htmlFor="handwriting-text"
          className="text-[11px] font-semibold text-muted"
        >
          VĂN BẢN NHẬN DIỆN · CÓ THỂ SỬA
        </label>
        <textarea
          id="handwriting-text"
          value={text}
          readOnly={isLocked}
          onChange={(event) => onChangeText(event.target.value)}
          placeholder="Văn bản nhận dạng từ ghi chú viết tay..."
          className={`min-h-[104px] w-full flex-1 resize-y rounded-lg border border-line p-2.5 text-xs leading-relaxed text-ink placeholder:text-muted focus:border-brand focus:outline-none ${
            isLocked ? "bg-page" : "bg-paper"
          }`}
        />
      </div>
    </SourceCard>
  );
}
