"use client";

import { useEffect } from "react";

// Trình duyệt hỏi lại khi bác sĩ F5 hoặc đóng tab lúc đang gửi dở, tránh để lại bộ nguồn thiếu trên máy chủ
export function useLeaveWarning(active) {
  useEffect(() => {
    if (!active) return undefined;
    const warn = (event) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);
}
