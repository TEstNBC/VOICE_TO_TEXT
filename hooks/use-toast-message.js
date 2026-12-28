"use client";

// Thông báo ngắn góc dưới màn hình bác sĩ: hiện chữ rồi tự ẩn sau 2,4 giây.

import { useCallback, useEffect, useRef, useState } from "react";

export function useToastMessage() {
  const [toastMessage, setToastMessage] = useState("");
  const toastTimerRef = useRef(null);

  // Hiện thông báo mới và hẹn giờ tự ẩn; thông báo cũ (nếu có) bị thay
  const showToast = useCallback((message) => {
    clearTimeout(toastTimerRef.current);
    setToastMessage(message);
    toastTimerRef.current = setTimeout(() => setToastMessage(""), 2400);
  }, []);

  useEffect(() => () => clearTimeout(toastTimerRef.current), []);

  return { toastMessage, showToast };
}
