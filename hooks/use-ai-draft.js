"use client";

// Hook cho nút "Soạn nháp bằng <nhà cung cấp> (thử)": gọi API kèm provider, giữ trạng thái đang soạn/lỗi/thông báo
// trong state tạm (không lưu nội dung khám ở trình duyệt) rồi báo tab "Nháp từ Claude" tải lại bản nháp mới.

import { useCallback, useEffect, useRef, useState } from "react";
import { composeDraftWithProviderRequest } from "../lib/claude-draft/ai-compose-client.js";
import { requestClaudeDraftRefresh } from "../lib/claude-draft/refresh-event.js";

export function useAiDraft({ caseId, provider = "", label = "" } = {}) {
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
    if (!caseId || !provider || busyRef.current) return;
    busyRef.current = true;
    setIsComposing(true);
    setErrorMessage("");
    setSuccessMessage("");
    const res = await composeDraftWithProviderRequest({ caseId, provider });
    busyRef.current = false;
    if (!aliveRef.current) return;
    setIsComposing(false);
    if (!res.ok) {
      setErrorMessage(res.error);
      return;
    }
    const removed = res.removedCount > 0 ? ` Đã bỏ ${res.removedCount} dòng không an toàn.` : "";
    const who = res.label || label;
    setSuccessMessage(`Đã soạn xong bản nháp bằng ${who}.${removed} Mở tab "Nháp từ Claude" để rà soát.`);
    requestClaudeDraftRefresh(caseId);
  }, [caseId, provider, label]);

  return { isComposing, errorMessage, successMessage, compose };
}
