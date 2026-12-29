"use client";

// Hook cho nút "Soạn nháp bằng FPT (thử)": gọi API, giữ trạng thái đang soạn/lỗi/thông báo trong state tạm
// (không lưu nội dung khám ở trình duyệt) rồi báo tab "Nháp từ Claude" tải lại bản nháp mới.

import { useCallback, useEffect, useRef, useState } from "react";
import { composeDraftWithFptRequest } from "../lib/claude-draft/fpt-compose-client.js";
import { requestClaudeDraftRefresh } from "../lib/claude-draft/refresh-event.js";

export function useFptDraft({ caseId } = {}) {
  const [isComposing, setIsComposing] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const busyRef = useRef(false);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const compose = useCallback(async () => {
    if (!caseId || busyRef.current) return;
    busyRef.current = true;
    setIsComposing(true);
    setErrorMessage("");
    setSuccessMessage("");
    const res = await composeDraftWithFptRequest({ caseId });
    busyRef.current = false;
    if (!aliveRef.current) return;
    setIsComposing(false);
    if (!res.ok) {
      setErrorMessage(res.error);
      return;
    }
    const removed = res.removedCount > 0 ? ` Đã bỏ ${res.removedCount} dòng không an toàn.` : "";
    setSuccessMessage(`Đã soạn xong bản nháp bằng FPT.${removed} Mở tab "Nháp từ Claude" để rà soát.`);
    requestClaudeDraftRefresh(caseId);
  }, [caseId]);

  return { isComposing, errorMessage, successMessage, compose };
}
