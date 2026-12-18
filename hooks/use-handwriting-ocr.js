"use client";

// Hook quản lý chọn ảnh, xác nhận che thông tin định danh và gọi API đọc chữ viết tay (/api/doc-chu).
// Nhận { caseId, onFileAccepted, onFileCleared, onRecognized, onNotify }; lưu File trên RAM theo mã ca và tự hủy khi đổi ca.

import { useCallback, useEffect, useRef, useState } from "react";
import { validateHandwritingFileMeta } from "@/lib/ocr/file-validator";

const REDACTED_REQUIRED_ERROR =
  "Vui lòng xác nhận ảnh đã được che họ tên và số điện thoại trước khi gửi.";

// Hook điều phối chọn ảnh, kiểm tra nhanh phía trình duyệt và gọi OCR theo từng mã ca
export function useHandwritingOcr({
  caseId,
  onFileAccepted,
  onFileCleared,
  onRecognized,
  onNotify,
}) {
  const [isReading, setIsReading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [ocrMeta, setOcrMeta] = useState(null);
  const [redactedByCaseId, setRedactedByCaseId] = useState({});

  // Giữ đối tượng File trên RAM theo từng mã ca; không lưu base64 vào state React
  const filesByCaseIdRef = useRef(new Map());
  const abortControllerRef = useRef(null);
  const requestIdRef = useRef(0);
  const isReadingRef = useRef(false);
  const redactedByCaseIdRef = useRef({});
  const latestRef = useRef({});

  // Cập nhật các callback mới nhất qua ref sau mỗi lần render
  useEffect(() => {
    latestRef.current = {
      onFileAccepted,
      onFileCleared,
      onRecognized,
      onNotify,
    };
  });

  // Hủy request OCR đang chạy (nếu có) và đặt lại trạng thái khối 02 khi đổi ca hoặc unmount
  const abortOcr = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    requestIdRef.current += 1;
    isReadingRef.current = false;
    setIsReading(false);
    setErrorMessage("");
    setOcrMeta(null);
  }, []);

  // Tự động hủy request đang bay mỗi khi bác sĩ đổi ca khám hoặc rời trang
  useEffect(() => {
    return () => {
      abortOcr();
    };
  }, [caseId, abortOcr]);

  // Xóa sạch bộ nhớ tạm lưu các tệp ảnh khi rời khỏi màn hình làm việc
  useEffect(() => {
    const filesMap = filesByCaseIdRef.current;
    return () => {
      filesMap.clear();
      redactedByCaseIdRef.current = {};
    };
  }, []);

  // Xóa thông báo lỗi hiện tại trên khối viết tay
  const clearError = useCallback(() => {
    setErrorMessage("");
  }, []);

  // Xóa badge kết quả OCR (ví dụ khi bác sĩ chuyển sang bấm Điền mẫu)
  const resetOcrMeta = useCallback(() => {
    setOcrMeta(null);
  }, []);

  // Cập nhật trạng thái tick xác nhận đã che họ tên và SĐT cho ca khám hiện tại
  const setRedactedConfirmed = useCallback(
    (checked) => {
      if (!caseId) {
        return;
      }
      const nextChecked = Boolean(checked);
      redactedByCaseIdRef.current = {
        ...redactedByCaseIdRef.current,
        [caseId]: nextChecked,
      };
      setRedactedByCaseId((prev) => ({ ...prev, [caseId]: nextChecked }));
      if (nextChecked) {
        setErrorMessage((prev) =>
          prev === REDACTED_REQUIRED_ERROR ? "" : prev
        );
      }
    },
    [caseId]
  );

  // Kiểm tra nhanh loại và dung lượng tệp ảnh khi bác sĩ chọn ảnh ở trình duyệt
  const selectFile = useCallback(
    (file) => {
      if (!caseId || !file) {
        return;
      }

      // Hủy mọi lần đọc cũ và đặt lại ô xác nhận che thông tin cho tệp mới
      abortOcr();
      redactedByCaseIdRef.current = {
        ...redactedByCaseIdRef.current,
        [caseId]: false,
      };
      setRedactedByCaseId((prev) => ({ ...prev, [caseId]: false }));

      const metaCheck = validateHandwritingFileMeta({
        size: file.size,
        type: file.type,
      });
      if (!metaCheck.ok) {
        filesByCaseIdRef.current.delete(caseId);
        latestRef.current.onFileCleared?.(caseId);
        setErrorMessage(metaCheck.error);
        return;
      }

      filesByCaseIdRef.current.delete(caseId);
      filesByCaseIdRef.current.set(caseId, file);
      latestRef.current.onFileAccepted?.(caseId, file);
    },
    [caseId, abortOcr]
  );

  // Gửi ảnh của ca hiện tại lên POST /api/doc-chu và trả kết quả về đúng targetCaseId
  const readHandwriting = useCallback(async () => {
    if (!caseId || isReadingRef.current) {
      return;
    }

    const file = filesByCaseIdRef.current.get(caseId);
    if (!file) {
      setErrorMessage("Vui lòng chọn ảnh ghi chú trước khi đọc chữ.");
      latestRef.current.onNotify?.("Chọn ảnh ghi chú trước.");
      return;
    }

    if (!redactedByCaseIdRef.current[caseId]) {
      setErrorMessage(REDACTED_REQUIRED_ERROR);
      latestRef.current.onNotify?.(
        "Cần xác nhận đã che họ tên và SĐT trước khi gửi."
      );
      return;
    }

    isReadingRef.current = true;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const myRequestId = requestIdRef.current + 1;
    requestIdRef.current = myRequestId;
    const targetCaseId = caseId;

    setErrorMessage("");
    setIsReading(true);

    const formData = new FormData();
    formData.append("caseId", targetCaseId);
    formData.append("image", file);
    formData.append("redactedConfirmed", "true");

    try {
      const response = await fetch("/api/doc-chu", {
        method: "POST",
        body: formData,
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
        isReadingRef.current = false;
        setErrorMessage(data?.error || "Không thể đọc chữ viết tay lúc này.");
        setIsReading(false);
        return;
      }

      const recognizedText = typeof data?.text === "string" ? data.text : "";
      const meta = {
        mode: data?.mode === "demo" ? "demo" : "live",
        provider: typeof data?.provider === "string" ? data.provider : "",
      };

      isReadingRef.current = false;
      setOcrMeta(meta);
      setIsReading(false);
      if (data?.truncated === true) {
        setErrorMessage(
          "Văn bản bị cắt vì ảnh quá nhiều chữ. Hãy chụp tách thành nhiều ảnh nhỏ rồi đọc lại."
        );
      }
      latestRef.current.onRecognized?.(targetCaseId, recognizedText, meta);
      latestRef.current.onNotify?.(
        data?.truncated === true
          ? "Mới đọc được một phần, hãy rà soát và chụp tách ảnh."
          : meta.mode === "demo"
            ? "Đã đọc chữ viết tay mẫu (Chế độ Demo)."
            : "Đã trích xuất chữ viết tay để bác sĩ rà soát."
      );
    } catch {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      if (!controller.signal.aborted && requestIdRef.current === myRequestId) {
        isReadingRef.current = false;
        setErrorMessage("Không kết nối được tới máy chủ để đọc chữ viết tay.");
        setIsReading(false);
      }
    }
  }, [caseId]);

  return {
    isReading,
    errorMessage,
    ocrMeta,
    isRedactedConfirmed: Boolean(caseId && redactedByCaseId[caseId]),
    selectFile,
    setRedactedConfirmed,
    readHandwriting,
    abortOcr,
    clearError,
    resetOcrMeta,
  };
}
