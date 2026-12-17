"use client";

// Hook quản lý gọi POST /api/gop-ho-so để gộp 4 nguồn thành bản nháp có gắn nhãn nguồn từng dòng.
// Chặn bấm đúp đồng bộ qua ref, khóa theo targetCaseId, giữ nguyên bản nháp cũ khi lỗi và tự hủy khi đổi ca/unmount.

import { useCallback, useEffect, useRef, useState } from "react";

// Hook điều phối trạng thái gộp hồ sơ, metadata Demo/Live và xử lý lỗi cho khối MergePanel
export function useMergeDraft({ caseId, onMerged, onNotify }) {
  const [isMerging, setIsMerging] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [mergeMeta, setMergeMeta] = useState(null);

  const isMergingRef = useRef(false);
  const abortControllerRef = useRef(null);
  const requestIdRef = useRef(0);
  const latestRef = useRef({});

  // Đồng bộ callback mới nhất vào ref sau mỗi lần render
  useEffect(() => {
    latestRef.current = { onMerged, onNotify };
  });

  // Hủy request gộp hồ sơ đang chạy và đặt lại trạng thái hiển thị
  const abortMerge = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    requestIdRef.current += 1;
    isMergingRef.current = false;
    setIsMerging(false);
    setErrorMessage("");
    setMergeMeta(null);
  }, []);

  // Tự động hủy request và xóa badge/lỗi khi chuyển ca khám hoặc rời màn hình
  useEffect(() => () => abortMerge(), [caseId, abortMerge]);

  const clearError = useCallback(() => setErrorMessage(""), []);

  // Gửi 4 nguồn lên POST /api/gop-ho-so và chỉ cập nhật bản nháp nếu vẫn thuộc đúng ca đã gửi
  const mergeDraft = useCallback(
    async ({ speechText, handwritingText, labItems, doctorNote }) => {
      if (!caseId || isMergingRef.current) return;

      const hasAnySource =
        Boolean(String(speechText ?? "").trim()) ||
        Boolean(String(handwritingText ?? "").trim()) ||
        (Array.isArray(labItems) && labItems.length > 0) ||
        Boolean(String(doctorNote ?? "").trim());

      if (!hasAnySource) {
        setErrorMessage("Chưa có dữ liệu từ nguồn nào để gộp bản nháp.");
        latestRef.current.onNotify?.("Chưa có nội dung để gộp.");
        return;
      }

      isMergingRef.current = true;
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const myRequestId = requestIdRef.current + 1;
      requestIdRef.current = myRequestId;
      const targetCaseId = caseId;

      setErrorMessage("");
      setIsMerging(true);

      try {
        const response = await fetch("/api/gop-ho-so", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            caseId: targetCaseId,
            speechText: String(speechText ?? ""),
            handwritingText: String(handwritingText ?? ""),
            labItems: Array.isArray(labItems) ? labItems : [],
            doctorNote: String(doctorNote ?? ""),
          }),
          signal: controller.signal,
        });
        const data = await response.json().catch(() => ({}));

        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        if (controller.signal.aborted || requestIdRef.current !== myRequestId) {
          return;
        }

        if (!response.ok) {
          isMergingRef.current = false;
          setErrorMessage(data?.error || "Không thể gộp thông tin hồ sơ lúc này.");
          setIsMerging(false);
          return;
        }

        const draft = typeof data?.draft === "string" ? data.draft : "";
        const meta = {
          mode: data?.mode === "demo" ? "demo" : "live",
          provider: typeof data?.provider === "string" ? data.provider : "",
        };

        isMergingRef.current = false;
        setMergeMeta(meta);
        setIsMerging(false);
        latestRef.current.onMerged?.(targetCaseId, draft, meta);
        latestRef.current.onNotify?.(
          meta.mode === "demo"
            ? "Đã gộp thông tin theo từng nguồn (Chế độ Demo)."
            : "Đã gộp thông tin hồ sơ theo từng nguồn."
        );
      } catch {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        if (!controller.signal.aborted && requestIdRef.current === myRequestId) {
          isMergingRef.current = false;
          setErrorMessage("Không kết nối được tới máy chủ để gộp thông tin hồ sơ.");
          setIsMerging(false);
        }
      }
    },
    [caseId]
  );

  return {
    isMerging,
    errorMessage,
    mergeMeta,
    mergeDraft,
    abortMerge,
    clearError,
  };
}
