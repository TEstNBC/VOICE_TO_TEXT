"use client";

// Khung thẻ chuẩn dùng chung cho 4 khối nguồn thông tin trên màn hình bác sĩ.
// Nhận props: title (tiêu đề), description (mô tả ngắn), statusText (trạng thái góc phải), children.
// collapsible: trên màn dưới 1024px khối thu gọn sẵn và có nút Mở/Thu gọn; từ 1024px luôn mở. Nội dung vẫn nằm trong trang (chỉ ẩn) nên không mất dữ liệu đang nhập.
// forceOpen: ép mở (ví dụ đang có lỗi) để bác sĩ không bỏ sót; lúc đó nút Thu gọn bị khóa.
// Màu trạng thái góc phải đổi theo ngữ cảnh: xám (chưa có), cam (đang xử lý/chờ xác nhận), xanh (đã có).

import { useState } from "react";
import { getSourceStatusToneClass } from "@/lib/doctor-workspace-helpers";

export default function SourceCard({
  title,
  description,
  statusText,
  children,
  collapsible = false,
  forceOpen = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  // Đồng bộ mở khối ngay trong lúc render khi forceOpen bật, để sau khi bác sĩ bấm xác nhận (forceOpen tắt) khối vẫn ở lại trạng thái mở và tiêu điểm không rơi vào ô đang ẩn
  if (forceOpen && !isOpen) setIsOpen(true);
  const bodyClass = !collapsible || isOpen || forceOpen ? "contents" : "hidden lg:contents";

  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-line bg-paper p-3.5 sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-lg font-bold text-ink">{title}</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {description}
          </p>
        </div>
        <div className="flex max-w-[45%] shrink-0 flex-col items-end gap-1.5">
          <span
            className={`text-right text-sm font-semibold ${getSourceStatusToneClass(statusText)}`}
          >
            {statusText}
          </span>
          {collapsible ? (
            <button
              type="button"
              aria-expanded={isOpen || forceOpen}
              aria-label={isOpen || forceOpen ? `Thu gọn mục ${title}` : `Mở mục ${title}`}
              disabled={forceOpen}
              onClick={() => setIsOpen((open) => !open)}
              className="inline-flex min-h-11 items-center rounded-lg border border-line bg-page px-3 text-sm font-semibold text-ink disabled:opacity-50 lg:hidden"
            >
              {isOpen || forceOpen ? "Thu gọn" : "Mở"}
            </button>
          ) : null}
        </div>
      </div>
      <div className={bodyClass}>{children}</div>
    </section>
  );
}
