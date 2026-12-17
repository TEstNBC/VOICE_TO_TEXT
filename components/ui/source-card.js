// Khung thẻ chuẩn dùng chung cho 4 khối nguồn thông tin trên màn hình bác sĩ.
// Nhận props: title (tiêu đề), description (mô tả ngắn), statusText (trạng thái góc phải), children.
// Màu trạng thái góc phải đổi theo ngữ cảnh: xám (chưa có), cam (đang xử lý/chờ xác nhận), xanh (đã có).

import { getSourceStatusToneClass } from "@/lib/doctor-workspace-helpers";

export default function SourceCard({
  title,
  description,
  statusText,
  children,
}) {
  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-line bg-paper p-3.5 sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-ink">{title}</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {description}
          </p>
        </div>
        <span
          className={`shrink-0 whitespace-nowrap text-[11px] font-semibold ${getSourceStatusToneClass(statusText)}`}
        >
          {statusText}
        </span>
      </div>
      {children}
    </section>
  );
}
