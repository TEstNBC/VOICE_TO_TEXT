"use client";

// Hook gọi POST /api/loc-trieu-chung để tách triệu chứng bệnh nhân kể kèm câu gốc cho bác sĩ tích chọn.
// Chặn bấm đúp đồng bộ qua ref, tự hủy khi đổi ca/unmount và chỉ ghi kết quả vào đúng targetCaseId đã gửi.

import { useCallback, useEffect, useRef, useState } from "react";
import { buildSymptomState } from "@/lib/symptoms/symptom-selection";

const SYMPTOMS_ENDPOINT = "/api/loc-trieu-chung";

// Hook điều phối trạng thái tìm triệu chứng, thông báo kết quả rỗng và lỗi kết nối theo từng ca khám
export function useSymptoms({ caseId, onExtracted, onNotify }) {
  const [isExtracting, setIsExtracting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [emptyMessage, setEmptyMessage] = useState("");

  const isExtractingRef = useRef(false);
  const abortControllerRef = useRef(null);
  const requestIdRef = useRef(0);
  const latestRef = useRef({});

  // Đồng bộ callback mới nhất vào ref sau mỗi lần render
  useEffect(() => {
    latestRef.current = { onExtracted, onNotify };
  });

  const clearMessages = useCallback(() => {
    setErrorMessage("");
    setEmptyMessage("");
  }, []);

  // Hủy request đang chạy và đặt lại thông báo khi đổi ca hoặc dừng thao tác
  const abortSymptoms = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    requestIdRef.current += 1;
    isExtractingRef.current = false;
    setIsExtracting(false);
    setErrorMessage("");
    setEmptyMessage("");
  }, []);

  // Tự động hủy request và xóa thông báo cũ khi chuyển ca khám hoặc rời màn hình
  useEffect(() => () => abortSymptoms(), [caseId, abortSymptoms]);

  // Gửi lời trao đổi hiện tại lên server để lọc triệu chứng; giữ nguyên sourceText lúc gửi
  const findSymptoms = useCallback(
    async (speechText) => {
      const sentText = typeof speechText === "string" ? speechText : "";
      if (!caseId || isExtractingRef.current || !sentText.trim()) return;

      isExtractingRef.current = true;
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const myRequestId = requestIdRef.current + 1;
      requestIdRef.current = myRequestId;
      const targetCaseId = caseId;

      setErrorMessage("");
      setEmptyMessage("");
      setIsExtracting(true);

      try {
        const response = await fetch(SYMPTOMS_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ caseId: targetCaseId, speechText: sentText }),
          signal: controller.signal,
        });
        const data = await response.json().catch(() => ({}));

        if (abortControllerRef.current === controller) abortControllerRef.current = null;
        if (controller.signal.aborted || requestIdRef.current !== myRequestId) return;

        if (!response.ok) {
          isExtractingRef.current = false;
          setErrorMessage(data?.error || "Không thể tìm triệu chứng lúc này.");
          setIsExtracting(false);
          return;
        }

        const mode = data?.mode === "demo" ? "demo" : "live";
        const nextState = buildSymptomState({
          sourceText: sentText,
          mode,
          items: Array.isArray(data?.items) ? data.items : [],
        });

        isExtractingRef.current = false;
        setIsExtracting(false);

        if (!nextState) {
          setEmptyMessage("Không tìm thấy triệu chứng nào");
          latestRef.current.onExtracted?.(targetCaseId, null);
          return;
        }

        latestRef.current.onExtracted?.(targetCaseId, nextState);
        latestRef.current.onNotify?.(
          mode === "demo"
            ? "Đã tách câu lời trao đổi (Chế độ Demo)."
            : `Đã tìm thấy ${nextState.items.length} triệu chứng.`
        );
      } catch {
        if (abortControllerRef.current === controller) abortControllerRef.current = null;
        if (!controller.signal.aborted && requestIdRef.current === myRequestId) {
          isExtractingRef.current = false;
          setErrorMessage("Không kết nối được tới máy chủ để tìm triệu chứng.");
          setIsExtracting(false);
        }
      }
    },
    [caseId]
  );

  return { isExtracting, errorMessage, emptyMessage, findSymptoms, abortSymptoms, clearMessages };
}
