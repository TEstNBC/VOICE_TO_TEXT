"use client";

// Hộp hỏi xác nhận nằm ngay trong trang (thay window.confirm): câu hỏi + 2 nút "Tiếp tục" / "Giữ nguyên".
// Dùng được ở màn 360px (nút xếp dọc, rộng hết hàng), nút cao tối thiểu 44px.

import { useEffect, useId, useRef } from "react";

export default function InlineConfirm({ question = "", onConfirm, onCancel }) {
  const keepRef = useRef(null);
  const titleId = useId();

  // Đưa tiêu điểm vào nút an toàn "Giữ nguyên": trang tự cuộn tới hộp, trình đọc màn hình đọc câu hỏi ngay
  useEffect(() => {
    if (question) keepRef.current?.focus();
  }, [question]);

  if (!question) return null;
  const buttonClass = "min-h-11 w-full rounded-lg border px-4 py-2 text-sm font-semibold sm:w-auto";
  return (
    <div
      role="alertdialog"
      aria-labelledby={titleId}
      onKeyDown={(event) => { if (event.key === "Escape") onCancel?.(); }}
      className="mt-2.5 min-w-0 rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950"
    >
      <p id={titleId} className="break-words text-base font-semibold leading-relaxed">{question}</p>
      <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
        <button type="button" onClick={onConfirm} className={`${buttonClass} border-brand bg-brand text-paper`}>
          Tiếp tục
        </button>
        <button type="button" ref={keepRef} onClick={onCancel} className={`${buttonClass} border-line bg-paper text-ink hover:border-brand`}>
          Giữ nguyên
        </button>
      </div>
    </div>
  );
}
