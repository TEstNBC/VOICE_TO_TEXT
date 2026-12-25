"use client";

// Hook quản lý chọn tệp ảnh/PDF phiếu xét nghiệm, xác nhận che họ tên/SĐT và gọi POST /api/doc-phieu-xn.
// Lưu File trên RAM theo từng mã ca, chặn bấm đúp và tự hủy request khi đổi ca, xóa phiếu hoặc unmount.

import { useCallback, useEffect, useRef, useState } from "react";
import { onlyIfReadFile } from "@/lib/agents/agent-run-request";
import { validateLabFileMeta } from "@/lib/labs/lab-file-validator";

const REDACTED_REQUIRED_ERROR =
  "Vui lòng xác nhận phiếu đã được che họ tên và số điện thoại trước khi gửi.";

// Hook điều phối chọn tệp, kiểm tra nhanh phía trình duyệt và gọi đọc phiếu xét nghiệm theo từng mã ca
export function useLabOcr({ caseId, onFileAccepted, onFileCleared, onRecognized, onNotify }) {
  const [isReading, setIsReading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [ocrMeta, setOcrMeta] = useState(null);
  const [redactedByCaseId, setRedactedByCaseId] = useState({});
  const [fileByCaseId, setFileByCaseId] = useState({});

  const filesByCaseIdRef = useRef(new Map());
  // Tệp đã đọc thành công gần nhất của mỗi ca: chỉ tệp này mới được gửi đi đối chiếu
  const readFileByCaseIdRef = useRef(new Map());
  const abortControllerRef = useRef(null);
  const requestIdRef = useRef(0);
  const isReadingRef = useRef(false);
  const redactedByCaseIdRef = useRef({});
  const latestRef = useRef({});

  // Đồng bộ các callback mới nhất vào ref sau mỗi lần render
  useEffect(() => {
    latestRef.current = { onFileAccepted, onFileCleared, onRecognized, onNotify };
  });

  // Hủy request đọc phiếu đang chạy (nếu có) và đặt lại trạng thái hiển thị của khối 03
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

  // Tự hủy request đang bay mỗi khi chuyển ca khám hoặc unmount
  useEffect(() => () => abortOcr(), [caseId, abortOcr]);

  // Dọn sạch bộ nhớ tạm lưu File khi rời khỏi màn hình làm việc
  useEffect(() => {
    const [filesMap, readMap] = [filesByCaseIdRef.current, readFileByCaseIdRef.current];
    return () => { filesMap.clear(); readMap.clear(); redactedByCaseIdRef.current = {}; };
  }, []);

  const clearError = useCallback(() => setErrorMessage(""), []);
  const resetOcrMeta = useCallback(() => setOcrMeta(null), []);
  // Chọn tệp mới mà chưa đọc thì không gửi đi, tránh so ảnh mới với chỉ số của tệp cũ
  const getFirstFile = useCallback(
    () => onlyIfReadFile(filesByCaseIdRef.current.get(caseId) ?? null, readFileByCaseIdRef.current.get(caseId)),
    [caseId]
  );
  const hasUnreadFile = () => filesByCaseIdRef.current.has(caseId) && !getFirstFile();

  // Đặt lại trạng thái xác nhận che thông tin cá nhân cho một mã ca cụ thể
  const resetRedactedForCase = useCallback((targetCaseId) => {
    redactedByCaseIdRef.current = { ...redactedByCaseIdRef.current, [targetCaseId]: false };
    setRedactedByCaseId((prev) => ({ ...prev, [targetCaseId]: false }));
  }, []);

  // Cập nhật checkbox xác nhận đã che họ tên và SĐT cho ca khám hiện tại
  const setRedactedConfirmed = useCallback(
    (checked) => {
      if (!caseId) return;
      const nextChecked = Boolean(checked);
      redactedByCaseIdRef.current = { ...redactedByCaseIdRef.current, [caseId]: nextChecked };
      setRedactedByCaseId((prev) => ({ ...prev, [caseId]: nextChecked }));
      if (nextChecked) {
        setErrorMessage((prev) => (prev === REDACTED_REQUIRED_ERROR ? "" : prev));
      }
    },
    [caseId]
  );

  // Kiểm tra nhanh loại/dung lượng tệp ảnh hoặc PDF khi bác sĩ chọn tệp mới
  const selectFile = useCallback(
    (file) => {
      if (!caseId || !file) return;
      abortOcr();
      resetRedactedForCase(caseId);

      const metaCheck = validateLabFileMeta({ size: file.size, type: file.type });
      if (!metaCheck.ok) {
        filesByCaseIdRef.current.delete(caseId);
        setFileByCaseId((prev) => ({ ...prev, [caseId]: null }));
        latestRef.current.onFileCleared?.(caseId);
        setErrorMessage(metaCheck.error);
        return;
      }

      filesByCaseIdRef.current.set(caseId, file);
      setFileByCaseId((prev) => ({ ...prev, [caseId]: file }));
      latestRef.current.onFileAccepted?.(caseId, file);
    },
    [caseId, abortOcr, resetRedactedForCase]
  );

  // Xóa tệp trên RAM, hủy request đang bay và đặt lại checkbox khi bác sĩ bấm Xóa phiếu
  const clearLabFile = useCallback(() => {
    abortOcr();
    if (!caseId) return;
    filesByCaseIdRef.current.delete(caseId);
    setFileByCaseId((prev) => ({ ...prev, [caseId]: null }));
    resetRedactedForCase(caseId);
  }, [caseId, abortOcr, resetRedactedForCase]);

  // Gửi tệp phiếu xét nghiệm lên POST /api/doc-phieu-xn và cập nhật kết quả đúng targetCaseId
  const readLab = useCallback(async () => {
    if (!caseId || isReadingRef.current) return;

    const file = filesByCaseIdRef.current.get(caseId);
    if (!file) {
      setErrorMessage("Vui lòng chọn ảnh hoặc PDF phiếu xét nghiệm trước khi đọc.");
      latestRef.current.onNotify?.("Chọn phiếu xét nghiệm trước.");
      return;
    }

    if (!redactedByCaseIdRef.current[caseId]) {
      setErrorMessage(REDACTED_REQUIRED_ERROR);
      latestRef.current.onNotify?.("Cần xác nhận đã che họ tên và SĐT trước khi gửi.");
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
    formData.append("file", file);
    formData.append("redactedConfirmed", "true");

    try {
      const response = await fetch("/api/doc-phieu-xn", { method: "POST", body: formData, signal: controller.signal });
      const data = await response.json().catch(() => ({}));

      if (abortControllerRef.current === controller) abortControllerRef.current = null;
      if (controller.signal.aborted || requestIdRef.current !== myRequestId) return;

      if (!response.ok) {
        isReadingRef.current = false;
        setErrorMessage(data?.error || "Không thể đọc phiếu xét nghiệm lúc này.");
        setIsReading(false);
        return;
      }

      const items = Array.isArray(data?.items) ? data.items : [];
      const meta = {
        mode: data?.mode === "demo" ? "demo" : "live",
        provider: typeof data?.provider === "string" ? data.provider : "",
      };

      isReadingRef.current = false;
      setOcrMeta(meta);
      setIsReading(false);
      readFileByCaseIdRef.current.set(targetCaseId, file);
      latestRef.current.onRecognized?.(targetCaseId, items, meta);
      const doneMsg = meta.mode === "demo" ? "Đã đọc phiếu xét nghiệm mẫu (Chế độ Demo)." : "Đã trích xuất các chỉ số xét nghiệm để đối chiếu.";
      latestRef.current.onNotify?.(doneMsg);
    } catch {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
      if (!controller.signal.aborted && requestIdRef.current === myRequestId) {
        isReadingRef.current = false;
        setErrorMessage("Không kết nối được tới máy chủ để đọc phiếu xét nghiệm.");
        setIsReading(false);
      }
    }
  }, [caseId]);

  return {
    isReading, errorMessage, ocrMeta,
    selectedFile: (caseId && fileByCaseId[caseId]) || null,
    isRedactedConfirmed: Boolean(caseId && redactedByCaseId[caseId]),
    selectFile, getFirstFile, hasUnreadFile, setRedactedConfirmed,
    readLab, clearLabFile, abortOcr, clearError, resetOcrMeta,
  };
}
