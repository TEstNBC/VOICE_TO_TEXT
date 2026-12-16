"use client";

// Khối nguồn 03: Phiếu xét nghiệm máu (chọn ảnh/PDF, xác nhận che tên/SĐT, gọi trích xuất và hiển thị bảng đối chiếu).
// Hiển thị dạng thẻ trên màn hình hẹp (360px) và bảng 4 cột từ sm:, với đủ 4 mức cờ (Cao, Thấp, Bình thường, Không so được).

import { LAB_DEFAULT_NOTE } from "@/lib/labs/constants";
import { formatLabFlagLabel } from "@/lib/draft-merger";
import { getLabFlagBadgeClass } from "@/lib/doctor-workspace-helpers";
import SourceCard from "@/components/ui/source-card";
import StatusBadge from "@/components/ui/status-badge";

// Hiển thị khối chọn ảnh/PDF phiếu xét nghiệm, xác nhận che thông tin cá nhân và bảng chỉ số đối chiếu
export default function LabSource({
  caseId,
  fileName,
  statusText,
  labItems,
  labNote,
  isReading = false,
  errorMessage = "",
  ocrMeta = null,
  isRedactedConfirmed = false,
  onToggleRedactedConfirmed,
  onFileChange,
  onReadLab,
  onFillSample,
  onClearLab,
}) {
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
      title="03 · Phiếu xét nghiệm máu"
      description="Tùy chọn. Đọc phiếu ngay tại đây để tiết kiệm thao tác."
      statusText={statusText}
    >
      <label
        className={`relative mt-3 block rounded-lg border border-dashed border-line bg-page p-3.5 text-center transition-colors ${
          isReading
            ? "cursor-not-allowed opacity-70"
            : "cursor-pointer focus-within:border-brand hover:border-brand"
        }`}
      >
        {/* Đổi key theo mã ca để reset input file sạch khi chuyển ca khám */}
        <input
          key={`lab-${caseId}`}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          disabled={isReading}
          onChange={handleFileInputChange}
          className="sr-only"
        />
        <span className="block text-xs font-semibold text-ink">
          Chọn ảnh / PDF phiếu xét nghiệm
        </span>
        <span className="mt-0.5 block break-words text-[11px] text-muted">
          JPG, PNG, WebP hoặc PDF · tối đa 5MB · không lưu tệp trên máy chủ
        </span>
      </label>

      {fileName ? (
        <p className="mt-2 break-all text-[11px] text-muted">
          Tệp đã chọn: {fileName}
        </p>
      ) : null}

      <label
        htmlFor={`lab-redacted-${caseId}`}
        className={`mt-2.5 flex items-start gap-2 rounded-lg border border-line bg-page px-2.5 py-2 text-xs leading-snug text-ink ${
          isReading ? "cursor-not-allowed opacity-70" : "cursor-pointer"
        }`}
      >
        <input
          id={`lab-redacted-${caseId}`}
          type="checkbox"
          checked={isRedactedConfirmed}
          disabled={isReading}
          onChange={(event) => onToggleRedactedConfirmed?.(event.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
        />
        <span className="min-w-0 break-words">
          Tôi xác nhận phiếu đã được che họ tên và số điện thoại trước khi gửi.
        </span>
      </label>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onReadLab}
          disabled={isReading}
          className={`rounded-lg border border-line bg-paper px-3 py-1.5 text-xs font-semibold ${
            isReading
              ? "cursor-not-allowed text-muted opacity-60"
              : "text-ink hover:border-brand"
          }`}
        >
          {isReading ? "Đang đọc phiếu..." : "✦ Đọc phiếu xét nghiệm"}
        </button>
        <button
          type="button"
          onClick={onFillSample}
          disabled={isReading}
          className={`rounded-lg border border-line bg-paper px-3 py-1.5 text-xs font-semibold ${
            isReading
              ? "cursor-not-allowed text-muted opacity-60"
              : "text-ink hover:border-brand"
          }`}
        >
          Điền phiếu mẫu
        </button>
        <button
          type="button"
          onClick={onClearLab}
          className="rounded-lg border border-line bg-paper px-3 py-1.5 text-xs font-semibold text-muted hover:border-brand hover:text-ink"
        >
          Xóa phiếu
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

      <div className="mt-3 flex-1 rounded-lg border border-line bg-page p-3 text-xs">
        {labItems.length === 0 ? (
          <p className="leading-relaxed text-muted">
            Chưa có phiếu xét nghiệm. Kết quả sẽ hiển thị chỉ số, đơn vị và
            khoảng tham chiếu để đối chiếu với phiếu gốc.
          </p>
        ) : (
          <>
            {/* Màn hình hẹp (<640px): hiển thị 2 tầng gọn gàng, không tràn ngang */}
            <ul className="space-y-2 sm:hidden">
              {labItems.map((item, index) => (
                <li
                  key={`${item.name}-${index}`}
                  className="rounded-lg border border-line bg-paper p-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 break-words font-semibold text-ink">
                      {item.name}
                    </span>
                    <StatusBadge
                      variant="flag"
                      className="shrink-0"
                      toneClassName={getLabFlagBadgeClass(item.flag)}
                    >
                      {formatLabFlagLabel(item.flag)}
                    </StatusBadge>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] text-muted">
                    <span className="min-w-0 break-words font-semibold text-ink">
                      {[item.value, item.unit].filter(Boolean).join(" ")}
                    </span>
                    <span className="break-words">
                      Tham chiếu: {item.reference || "—"}
                    </span>
                  </div>
                </li>
              ))}
            </ul>

            {/* Từ màn hình sm trở lên: hiển thị bảng 4 cột */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-[11px] text-muted">
                    <th className="py-1.5 pr-2 font-semibold">Chỉ số</th>
                    <th className="px-2 py-1.5 font-semibold">Kết quả</th>
                    <th className="px-2 py-1.5 font-semibold">Tham chiếu</th>
                    <th className="py-1.5 pl-2 text-right font-semibold">
                      Mức độ
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {labItems.map((item, index) => (
                    <tr
                      key={`${item.name}-${index}`}
                      className="border-b border-line last:border-b-0"
                    >
                      <td className="py-2 pr-2 font-medium text-ink">
                        {item.name}
                      </td>
                      <td className="px-2 py-2 font-semibold text-ink">
                        {[item.value, item.unit].filter(Boolean).join(" ")}
                      </td>
                      <td className="px-2 py-2 text-muted">
                        {item.reference || "—"}
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <StatusBadge
                          variant="flag"
                          className="inline-block"
                          toneClassName={getLabFlagBadgeClass(item.flag)}
                        >
                          {formatLabFlagLabel(item.flag)}
                        </StatusBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="mt-2.5 text-[11px] leading-relaxed text-muted">
              {labNote || LAB_DEFAULT_NOTE}
            </p>
          </>
        )}
      </div>
    </SourceCard>
  );
}
