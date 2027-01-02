"use client";

// Khối nguồn 03: Phiếu xét nghiệm máu (chọn ảnh/PDF, xác nhận che tên/SĐT, gọi trích xuất và ủy quyền hiển thị cho LabResultsPanel).
// Truyền key={caseId || "default"} xuống LabResultsPanel để tự đóng lại phần bình thường khi đổi ca khám.

import SourceCard from "@/components/ui/source-card";
import ModeBadge from "@/components/ui/mode-badge";
import LabResultsPanel from "./lab-results-panel";

// Hiển thị khối chọn ảnh/PDF phiếu xét nghiệm, xác nhận che thông tin cá nhân và bảng chỉ số đối chiếu
export default function LabSource({
  caseId, fileName, statusText, labItems, labNote, isReading = false, isLocked = false, aiApiEnabled = false,
  errorMessage = "", ocrMeta = null, isRedactedConfirmed = false,
  onToggleRedactedConfirmed, onFileChange, onReadLab, onFillSample, onClearLab,
}) {
  const isDisabled = isReading || isLocked;

  // Đọc đối tượng File từ input và đặt lại value để có thể chọn lại cùng một tệp
  function handleFileInputChange(event) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (file) onFileChange?.(file);
  }

  return (
    <SourceCard
      title="3 · Phiếu xét nghiệm máu"
      description={aiApiEnabled ? "Tùy chọn. Đọc phiếu ngay tại đây để tiết kiệm thao tác." : "Tùy chọn. Chọn ảnh, tích xác nhận, rồi dùng Khu vực cho Claude ở cuối trang."}
      statusText={statusText}
      collapsible
      forceOpen={Boolean(errorMessage)}
    >
      <label
        className={`relative mt-3 block min-h-11 rounded-lg border border-dashed border-line bg-page p-3.5 text-center transition-colors ${
          isDisabled ? "cursor-not-allowed opacity-70" : "cursor-pointer focus-within:border-brand hover:border-brand"
        }`}
      >
        {/* Đổi key theo mã ca để reset input file sạch khi chuyển ca khám */}
        <input
          key={`lab-${caseId}`}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          disabled={isDisabled}
          onChange={handleFileInputChange}
          className="sr-only"
        />
        <span className="block text-sm font-semibold text-ink">Chọn ảnh / PDF phiếu xét nghiệm</span>
        <span className="mt-0.5 block break-words text-sm text-muted">
          JPG, PNG, WebP hoặc PDF · tối đa 5MB · chỉ lưu trên máy chủ khi bạn bấm Lưu tạm cho Claude
        </span>
      </label>

      {/* fileName là nhãn trung tính "Tệp 1 · dung lượng" do hook tạo, không phải tên tệp gốc */}
      {fileName ? <p className="mt-2 break-words text-sm text-muted">Đã chọn: {fileName}</p> : null}

      <label
        htmlFor={`lab-redacted-${caseId}`}
        className={`mt-2.5 flex min-h-11 items-start gap-2 rounded-lg border border-line bg-page px-2.5 py-2 text-sm leading-snug text-ink ${
          isDisabled ? "cursor-not-allowed opacity-70" : "cursor-pointer"
        }`}
      >
        <input
          id={`lab-redacted-${caseId}`}
          type="checkbox"
          checked={isRedactedConfirmed}
          disabled={isDisabled}
          onChange={(event) => onToggleRedactedConfirmed?.(event.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
        />
        <span className="min-w-0 break-words">
          Tôi xác nhận phiếu đã được che họ tên và số điện thoại trước khi gửi.
        </span>
      </label>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {aiApiEnabled ? (
          <button
            type="button"
            onClick={onReadLab}
            disabled={isDisabled}
            className={`min-h-11 rounded-lg border border-line bg-paper px-3 py-1.5 text-sm font-semibold ${
              isDisabled ? "cursor-not-allowed text-muted opacity-60" : "text-ink hover:border-brand"
            }`}
          >
            {isReading ? "Đang đọc phiếu..." : "✦ Đọc phiếu xét nghiệm"}
          </button>
        ) : null}
        <button
          type="button"
          onClick={onFillSample}
          disabled={isDisabled}
          className={`min-h-11 rounded-lg border border-line bg-paper px-3 py-1.5 text-sm font-semibold ${
            isDisabled ? "cursor-not-allowed text-muted opacity-60" : "text-ink hover:border-brand"
          }`}
        >
          Điền phiếu mẫu
        </button>
        <button
          type="button"
          onClick={onClearLab}
          disabled={isDisabled}
          className={`min-h-11 rounded-lg border border-line bg-paper px-3 py-1.5 text-sm font-semibold ${
            isDisabled ? "cursor-not-allowed text-muted opacity-60" : "text-muted hover:border-brand hover:text-ink"
          }`}
        >
          Xóa phiếu
        </button>
        {ocrMeta ? (
          <ModeBadge
            mode={ocrMeta.mode}
            label={`${ocrMeta.mode === "demo" ? "Chế độ Demo" : "Live"}${ocrMeta.provider ? ` · ${ocrMeta.provider}` : ""}`}
          />
        ) : null}
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="mt-2.5 break-words rounded-lg border border-alert-line bg-alert-soft px-2.5 py-2 text-sm leading-relaxed text-alert-ink"
        >
          {errorMessage}
        </div>
      ) : null}

      <div className="mt-3 flex-1 rounded-lg border border-line bg-page p-3 text-sm">
        {labItems.length === 0 ? (
          <p className="leading-relaxed text-muted">
            Chưa có phiếu xét nghiệm. Kết quả sẽ hiển thị chỉ số, đơn vị và khoảng tham chiếu để đối chiếu với phiếu gốc.
          </p>
        ) : (
          <LabResultsPanel key={caseId || "default"} labItems={labItems} labNote={labNote} />
        )}
      </div>
    </SourceCard>
  );
}
