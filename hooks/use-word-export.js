"use client";

// Hook quản lý gọi POST /api/xuat-word để tải file Word (.docx) của hồ sơ đã duyệt & ký.
// Chặn bấm đúp bằng ref, hủy AbortController khi đổi ca/unmount và giải phóng object URL 1 giây sau khi bấm tải.

import { useCallback, useEffect, useRef, useState } from "react";

// Trích tên tệp an toàn từ header Content-Disposition nếu máy chủ trả về
function resolveDownloadFilename(contentDisposition, caseId) {
  const match = String(contentDisposition ?? "").match(/filename="([A-Za-z0-9._-]+)"/);
  if (match?.[1]) return match[1];
  const safeId = String(caseId ?? "").replace(/[^A-Za-z0-9-]/g, "");
  return `Ho-so-${safeId || "ca-kham"}.docx`;
}

// Thời gian chờ trước khi thu hồi object URL: thu hồi ngay sau click làm một số trình duyệt hủy tải
export const REVOKE_OBJECT_URL_DELAY_MS = 1000;

// Kích hoạt tải tệp blob xuống máy người dùng, thu hồi object URL sau 1 giây để tải ổn định
export function triggerBlobDownload(blob, filename) {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  try {
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    // Vẫn luôn thu hồi URL (kể cả khi click lỗi) để không rò bộ nhớ, chỉ là trễ 1 giây
    setTimeout(() => URL.revokeObjectURL(objectUrl), REVOKE_OBJECT_URL_DELAY_MS);
  }
}

// Hook điều phối trạng thái đang tạo file Word, xử lý lỗi và gọi callback sau khi tải thành công
export function useWordExport({ caseId, onExported, onNotify }) {
  const [isExporting, setIsExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const isExportingRef = useRef(false);
  const abortControllerRef = useRef(null);
  const requestIdRef = useRef(0);
  const latestRef = useRef({});

  // Đồng bộ callback mới nhất vào ref sau mỗi lần render
  useEffect(() => {
    latestRef.current = { onExported, onNotify };
  });

  // Hủy yêu cầu xuất Word đang chạy và đặt lại trạng thái
  const abortExport = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    requestIdRef.current += 1;
    isExportingRef.current = false;
    setIsExporting(false);
    setErrorMessage("");
  }, []);

  // Tự động hủy request và xóa thông báo lỗi khi chuyển ca khám hoặc rời màn hình
  useEffect(() => () => abortExport(), [caseId, abortExport]);

  const clearError = useCallback(() => setErrorMessage(""), []);

  // Gọi POST /api/xuat-word và kích hoạt tải file Ho-so-CA-xxx.docx nếu vẫn thuộc đúng ca đã gửi
  const exportWord = useCallback(
    async ({ workflowStatus, approvalConfirmed, approvedAt, mergedDraft, labItems }) => {
      if (!caseId || isExportingRef.current) return;

      isExportingRef.current = true;
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const myRequestId = requestIdRef.current + 1;
      requestIdRef.current = myRequestId;
      const targetCaseId = caseId;

      setErrorMessage("");
      setIsExporting(true);

      try {
        const response = await fetch("/api/xuat-word", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            caseId: targetCaseId,
            workflowStatus,
            approvalConfirmed,
            approvedAt: String(approvedAt ?? ""),
            mergedDraft: String(mergedDraft ?? ""),
            labItems: Array.isArray(labItems) ? labItems : [],
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          if (abortControllerRef.current === controller) abortControllerRef.current = null;
          if (controller.signal.aborted || requestIdRef.current !== myRequestId) return;

          isExportingRef.current = false;
          setErrorMessage(data?.error || "Không thể xuất file Word lúc này.");
          setIsExporting(false);
          return;
        }

        const blob = await response.blob();
        if (abortControllerRef.current === controller) abortControllerRef.current = null;
        if (controller.signal.aborted || requestIdRef.current !== myRequestId) return;

        const filename = resolveDownloadFilename(
          response.headers.get("content-disposition"),
          targetCaseId
        );
        triggerBlobDownload(blob, filename);

        isExportingRef.current = false;
        setIsExporting(false);
        latestRef.current.onExported?.(targetCaseId, filename);
        latestRef.current.onNotify?.(`Đã xuất file ${filename}.`);
      } catch {
        if (abortControllerRef.current === controller) abortControllerRef.current = null;
        if (!controller.signal.aborted && requestIdRef.current === myRequestId) {
          isExportingRef.current = false;
          setErrorMessage("Không kết nối được tới máy chủ để xuất file Word.");
          setIsExporting(false);
        }
      }
    },
    [caseId]
  );

  return {
    isExporting,
    errorMessage,
    exportWord,
    abortExport,
    clearError,
  };
}
