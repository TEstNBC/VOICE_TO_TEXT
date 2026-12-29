"use client";

// Hộp hỏi xác nhận nằm ngay trong trang (thay hộp xác nhận mặc định của trình duyệt): câu hỏi + 2 nút "Tiếp tục" / "Giữ nguyên".
// Dùng được ở màn 360px (nút xếp dọc, rộng hết hàng), nút cao tối thiểu 44px.

import { useEffect, useId, useRef } from "react";

export default function InlineConfirm({ question = "", onConfirm, onCancel }) {
  const keepRef = useRef(null);
  const boxRef = useRef(null);
  const titleId = useId();

  // Mở hộp: nhớ phần tử đang có tiêu điểm (thường là nút vừa bấm), rồi đưa tiêu điểm vào nút an toàn "Giữ nguyên"
  // để trang tự cuộn tới hộp và trình đọc màn hình đọc câu hỏi ngay. Đóng hộp: trả tiêu điểm về chỗ cũ nếu còn trên trang
  useEffect(() => {
    if (!question) return undefined;
    const opener = document.activeElement;
    keepRef.current?.focus();
    return () => {
      // Chỉ trả tiêu điểm khi nó còn trong hộp hoặc đã rơi về body; bác sĩ vừa bấm chỗ khác (ví dụ chọn ca) thì để nguyên
      const active = document.activeElement;
      const lostFocus = !active || active === document.body || Boolean(boxRef.current?.contains(active));
      if (lostFocus && opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [question]);

  if (!question) return null;
  const buttonClass = "min-h-11 w-full rounded-lg border px-4 py-2 text-sm font-semibold sm:w-auto";
  return (
    <div
      ref={boxRef}
      role="alertdialog"
      aria-labelledby={titleId}
      onKeyDown={(event) => { if (event.key === "Escape") onCancel?.(); }}
      className="mt-2.5 min-w-0 rounded-lg border border-warn-line-strong bg-warn-soft p-3 text-sm text-warn-ink"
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
