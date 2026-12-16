"use client";

// Khối nguồn 03: Phiếu xét nghiệm máu (chọn tệp mẫu, hiển thị dạng thẻ trên mobile và bảng 4 cột từ sm:).
// Nhận props: caseId, fileName, statusText, labItems, labNote, onFileChange, onReadLab, onFillSample, onClearLab.
// Việc sau sẽ nối trích xuất phiếu xét nghiệm thật ở đây; giai đoạn 1 không gửi tệp ra ngoài.

import { formatLabFlagLabel } from "@/lib/draft-merger";
import { getLabFlagBadgeClass } from "@/lib/doctor-workspace-helpers";
import SourceCard from "@/components/ui/source-card";
import StatusBadge from "@/components/ui/status-badge";

export default function LabSource({
  caseId,
  fileName,
  statusText,
  labItems,
  labNote,
  onFileChange,
  onReadLab,
  onFillSample,
  onClearLab,
}) {
  return (
    <SourceCard
      title="03 · Phiếu xét nghiệm máu"
      description="Tùy chọn. Đọc phiếu ngay tại đây để tiết kiệm thao tác."
      statusText={statusText}
    >
      <label className="mt-3 block cursor-pointer rounded-lg border border-dashed border-line bg-page p-3.5 text-center transition-colors focus-within:border-brand hover:border-brand">
        {/* Đổi key theo mã ca để reset input file sạch khi chuyển ca khám */}
        <input
          key={`lab-${caseId}`}
          type="file"
          accept="image/*,.pdf"
          onChange={onFileChange}
          className="sr-only"
        />
        <span className="block text-xs font-semibold text-ink">
          Chọn ảnh / PDF phiếu xét nghiệm
        </span>
        <span className="mt-0.5 block text-[11px] text-muted">
          Tệp mẫu không gửi ra ngoài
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
          onClick={onReadLab}
          className="rounded-lg border border-line bg-paper px-3 py-1.5 text-xs font-semibold text-ink hover:border-brand"
        >
          ✦ Đọc phiếu xét nghiệm
        </button>
        <button
          type="button"
          onClick={onFillSample}
          className="rounded-lg border border-line bg-paper px-3 py-1.5 text-xs font-semibold text-ink hover:border-brand"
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
      </div>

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
              {labItems.map((item) => (
                <li
                  key={item.name}
                  className="rounded-lg border border-line bg-paper p-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 font-semibold text-ink">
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
                    <span className="font-semibold text-ink">
                      {item.value} {item.unit}
                    </span>
                    <span>Tham chiếu: {item.reference}</span>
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
                  {labItems.map((item) => (
                    <tr
                      key={item.name}
                      className="border-b border-line last:border-b-0"
                    >
                      <td className="py-2 pr-2 font-medium text-ink">
                        {item.name}
                      </td>
                      <td className="px-2 py-2 font-semibold text-ink">
                        {item.value} {item.unit}
                      </td>
                      <td className="px-2 py-2 text-muted">{item.reference}</td>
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
              {labNote ||
                "Kết quả chỉ dùng để đối chiếu nhanh, không thay thế phiếu gốc và không kết luận chẩn đoán."}
            </p>
          </>
        )}
      </div>
    </SourceCard>
  );
}
