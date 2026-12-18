"use client";

// Thanh đếm ký tự và danh sách các chỗ chữ viết tay chưa chắc ([... ?], [không rõ]) để bác sĩ bấm nhảy tới sửa nhanh.
// Hiển thị ngay dưới ô văn bản của khối 02, tối ưu gọn gàng cho màn hình 360px.

import { useMemo } from "react";
import { extractUncertainOcrItems } from "@/lib/ocr/uncertain-markers";

// Hiển thị số ký tự và các chip nhảy tới vị trí chữ chưa chắc
export default function HandwritingReviewHint({
  text = "",
  maxChars = 12000,
  onSelectMarker,
  disabled = false,
}) {
  const value = typeof text === "string" ? text : "";
  const len = value.length;
  const items = useMemo(() => extractUncertainOcrItems(value), [value]);

  if (len === 0) return null;

  const isOverLimit = len > maxChars;

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className={isOverLimit ? "font-semibold text-alert-ink" : "text-muted"}>
          {len.toLocaleString("vi-VN")} / {maxChars.toLocaleString("vi-VN")} ký tự
        </span>
      </div>

      {items.length > 0 ? (
        <div className="min-w-0 rounded-lg border border-amber-200 bg-amber-50/80 p-2.5">
          <p className="text-xs font-semibold text-amber-950">
            Cần bác sĩ xem lại {items.length} chỗ chữ viết tay chưa chắc (bấm để nhảy tới sửa):
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => onSelectMarker?.(item)}
                className="min-h-9 max-w-full whitespace-normal break-words rounded-md border border-amber-300 bg-paper px-2.5 py-1 text-left text-xs text-amber-950 hover:border-brand disabled:cursor-not-allowed disabled:opacity-60"
              >
                {item.contextLabel}: <span className="font-semibold">{item.marker}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
