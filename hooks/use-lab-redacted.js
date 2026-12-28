"use client";

// Hook con của use-lab-ocr: nhớ checkbox "đã che họ tên/SĐT" theo từng mã ca (state + ref đồng bộ), dọn khi unmount.

import { useCallback, useEffect, useRef, useState } from "react";

export const REDACTED_REQUIRED_ERROR =
  "Vui lòng xác nhận phiếu đã được che họ tên và số điện thoại trước khi gửi.";

export function useLabRedacted({ caseId, setErrorMessage }) {
  const [redactedByCaseId, setRedactedByCaseId] = useState({});
  const redactedByCaseIdRef = useRef({});

  // Dọn trạng thái xác nhận khi rời khỏi màn hình làm việc
  useEffect(() => () => { redactedByCaseIdRef.current = {}; }, []);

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
    [caseId, setErrorMessage]
  );

  return { redactedByCaseId, redactedByCaseIdRef, resetRedactedForCase, setRedactedConfirmed };
}
