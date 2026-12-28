"use client";

// Hook quản lý chọn nhiều ảnh/PDF, xác nhận che thông tin định danh và gọi API đọc chữ viết tay (/api/doc-chu).
// Nhận { caseId, onFileAccepted, onFileCleared, onRecognized, onNotify }; lưu File trên RAM theo mã ca và tự hủy khi đổi ca.

import { useCallback, useEffect, useRef, useState } from "react";
import { getReadHandwritingFile, rememberHandwritingRead } from "@/lib/agents/agent-run-request";
import { pickOcrFiles } from "@/lib/ocr/pick-files";
import { buildOcrNotice, readFilesWithOcr, summarizeOcrResults } from "@/lib/ocr/read-files-client";
import { formatNeutralFileLabel } from "@/lib/doctor-workspace-helpers";

const REDACTED_REQUIRED_ERROR = "Vui lòng xác nhận ảnh đã được che họ tên và số điện thoại trước khi gửi.";

// Hook điều phối chọn tệp, kiểm tra nhanh phía trình duyệt và gọi OCR theo từng mã ca
export function useHandwritingOcr({ caseId, onFileAccepted, onFileCleared, onRecognized, onNotify }) {
  const [isReading, setIsReading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [ocrMeta, setOcrMeta] = useState(null);
  const [redactedByCaseId, setRedactedByCaseId] = useState({});
  const [filesByCaseId, setFilesByCaseId] = useState({});

  // Giữ đối tượng File trên RAM theo từng mã ca; không lưu base64 vào state React
  const filesByCaseIdRef = useRef(new Map());
  // Lần đọc thành công gần nhất của mỗi ca: đúng mảng tệp đã đọc + tệp 1 nếu ra chữ
  const readByCaseIdRef = useRef(new Map());
  const abortControllerRef = useRef(null);
  const requestIdRef = useRef(0);
  const isReadingRef = useRef(false);
  const redactedByCaseIdRef = useRef({});
  const latestRef = useRef({});

  // Cập nhật các callback mới nhất qua ref sau mỗi lần render
  useEffect(() => {
    latestRef.current = { onFileAccepted, onFileCleared, onRecognized, onNotify };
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
  useEffect(() => () => abortOcr(), [caseId, abortOcr]);

  // Xóa sạch bộ nhớ tạm lưu các tệp khi rời khỏi màn hình làm việc
  useEffect(() => {
    const [filesMap, readMap] = [filesByCaseIdRef.current, readByCaseIdRef.current];
    return () => {
      filesMap.clear();
      readMap.clear();
      redactedByCaseIdRef.current = {};
    };
  }, []);

  const clearError = useCallback(() => setErrorMessage(""), []);
  const resetOcrMeta = useCallback(() => setOcrMeta(null), []);
  // Chỉ đưa ảnh đi đối chiếu khi danh sách tệp còn đúng như lúc đọc ra chữ, tránh so ảnh cũ với chữ tệp khác
  const getFirstFile = useCallback(
    () => getReadHandwritingFile(filesByCaseIdRef.current.get(caseId), readByCaseIdRef.current.get(caseId)),
    [caseId]
  );
  const hasUnreadFile = () => Boolean(filesByCaseIdRef.current.get(caseId)?.length) && !getFirstFile();

  // Cập nhật trạng thái tick xác nhận đã che họ tên và SĐT cho ca khám hiện tại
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

  // Ghi danh sách tệp mới của ca vào ref và state hiển thị, rồi báo cho bản nháp; đổi tệp thì phải xác nhận che lại
  const commitFiles = useCallback(
    (files) => {
      abortOcr();
      redactedByCaseIdRef.current = { ...redactedByCaseIdRef.current, [caseId]: false };
      setRedactedByCaseId((prev) => ({ ...prev, [caseId]: false }));
      filesByCaseIdRef.current.set(caseId, files);
      setFilesByCaseId((prev) => ({ ...prev, [caseId]: files }));
      if (files.length === 0) latestRef.current.onFileCleared?.(caseId);
      else latestRef.current.onFileAccepted?.(caseId, files);
    },
    [caseId, abortOcr]
  );

  // Thêm các tệp vừa chọn (tối đa OCR_MAX_FILES), bỏ tệp sai loại/dung lượng và báo lý do
  const selectFiles = useCallback(
    (fileList) => {
      const picked = Array.from(fileList ?? []);
      if (!caseId || picked.length === 0) return;

      const { accepted, firstError } = pickOcrFiles({
        current: filesByCaseIdRef.current.get(caseId) ?? [],
        picked,
      });
      // Không đổi danh sách thì giữ nguyên tick xác nhận và kết quả cũ, chỉ báo lỗi
      if (accepted.length > (filesByCaseIdRef.current.get(caseId) ?? []).length) commitFiles(accepted);
      setErrorMessage(firstError);
    },
    [caseId, commitFiles]
  );

  // Bỏ một tệp khỏi danh sách của ca hiện tại theo vị trí
  const removeFile = useCallback(
    (index) => {
      const current = filesByCaseIdRef.current.get(caseId) ?? [];
      commitFiles(current.filter((_, i) => i !== index));
    },
    [caseId, commitFiles]
  );

  // Gửi từng tệp của ca hiện tại lên /api/doc-chu (song song tối đa 2) rồi ghép kết quả về đúng targetCaseId
  const readHandwriting = useCallback(async () => {
    if (!caseId || isReadingRef.current) return;

    const files = filesByCaseIdRef.current.get(caseId) ?? [];
    if (files.length === 0) {
      setErrorMessage("Vui lòng chọn ảnh hoặc PDF ghi chú trước khi đọc chữ.");
      latestRef.current.onNotify?.("Chọn ảnh ghi chú trước.");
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

    let results;
    try {
      results = await readFilesWithOcr({ caseId: targetCaseId, files, signal: controller.signal });
    } catch {
      results = [];
    }

    if (abortControllerRef.current === controller) abortControllerRef.current = null;
    if (controller.signal.aborted || requestIdRef.current !== myRequestId) return;

    isReadingRef.current = false;
    setIsReading(false);

    const summary = summarizeOcrResults(results);
    if (summary.okCount === 0) {
      setErrorMessage(summary.warnings.join(" · ") || "Không thể đọc chữ viết tay lúc này.");
      return;
    }
    const { text, meta, warnings } = summary;
    readByCaseIdRef.current.set(targetCaseId, rememberHandwritingRead(files, results));
    setOcrMeta(meta);
    setErrorMessage(warnings.join(" · "));
    latestRef.current.onRecognized?.(targetCaseId, text, meta);
    latestRef.current.onNotify?.(buildOcrNotice(summary));
  }, [caseId]);

  const selectedFiles = (caseId && filesByCaseId[caseId]) || [];
  return {
    isReading, errorMessage, ocrMeta, selectedFiles,
    // Chỉ đưa nhãn trung tính "Tệp N · dung lượng" ra giao diện, không đưa tên tệp gốc (có thể chứa họ tên bệnh nhân)
    fileItems: selectedFiles.map((file, index) => ({ label: formatNeutralFileLabel(index + 1, file?.size), size: file?.size ?? 0 })),
    isRedactedConfirmed: Boolean(caseId && redactedByCaseId[caseId]),
    selectFiles, getFirstFile, hasUnreadFile, removeFile, setRedactedConfirmed,
    readHandwriting, abortOcr, clearError, resetOcrMeta,
  };
}
