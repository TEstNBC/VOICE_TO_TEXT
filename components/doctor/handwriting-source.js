"use client";

// Khối nguồn 02: Ghi chú viết tay (chọn ảnh trên trình duyệt, OCR mô phỏng và ô sửa văn bản).
// Nhận props: caseId, fileName, statusText, text, onFileChange, onReadHandwriting, onFillSample, onChangeText.
// Việc sau sẽ nối OCR thật ở đây; giai đoạn 1 không tải hay lưu ảnh lên máy chủ.

import SourceCard from "@/components/ui/source-card";

export default function HandwritingSource({
  caseId,
  fileName,
  statusText,
  text,
  onFileChange,
  onReadHandwriting,
  onFillSample,
  onChangeText,
}) {
  return (
    <SourceCard
      title="02 · Ghi chú viết tay"
      description="Chụp hoặc chọn ảnh ghi chú. Trích xuất chữ để bác sĩ rà soát."
      statusText={statusText}
    >
      <label className="mt-3 block cursor-pointer rounded-lg border border-dashed border-line bg-page p-3.5 text-center transition-colors focus-within:border-brand hover:border-brand">
        {/* Đổi key theo mã ca để reset input file sạch khi chuyển ca khám */}
        <input
          key={`handwriting-${caseId}`}
          type="file"
          accept="image/*"
          onChange={onFileChange}
          className="sr-only"
        />
        <span className="block text-xs font-semibold text-ink">
          Chụp / chọn ảnh ghi chú
        </span>
        <span className="mt-0.5 block text-[11px] text-muted">
          Ảnh chỉ đọc tên tệp trên trình duyệt, không lưu máy chủ
        </span>
      </label>

      {fileName ? (
        <p className="mt-2 break-all text-[11px] text-muted">
          Tệp đã chọn: {fileName}
        </p>
      ) : null}

      <div className="mt-2.5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onReadHandwriting}
          className="rounded-lg border border-line bg-paper px-3 py-1.5 text-xs font-semibold text-ink hover:border-brand"
        >
          ✦ Đọc chữ trong ảnh
        </button>
        <button
          type="button"
          onClick={onFillSample}
          className="rounded-lg border border-line bg-paper px-3 py-1.5 text-xs font-semibold text-ink hover:border-brand"
        >
          Điền mẫu
        </button>
      </div>

      <div className="mt-3 flex flex-1 flex-col gap-1.5">
        <label
          htmlFor="handwriting-text"
          className="text-[11px] font-semibold text-muted"
        >
          VĂN BẢN NHẬN DIỆN · CÓ THỂ SỬA
        </label>
        <textarea
          id="handwriting-text"
          value={text}
          onChange={(event) => onChangeText(event.target.value)}
          placeholder="Văn bản nhận dạng từ ghi chú viết tay..."
          className="min-h-[104px] w-full flex-1 resize-y rounded-lg border border-line bg-paper p-2.5 text-xs leading-relaxed text-ink placeholder:text-muted focus:border-brand focus:outline-none"
        />
      </div>
    </SourceCard>
  );
}
