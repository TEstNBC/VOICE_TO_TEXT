"use client";

// Theo dõi chuyển trạng thái hồ sơ sang đã duyệt (approved) trên cùng một mã ca khám.
// Chỉ kích hoạt khi ca đang mở chuyển từ trạng thái khác sang approved, không chạy nhầm khi đổi sang một ca đã duyệt sẵn.

import { useEffect, useRef } from "react";

// Kiểm tra hai mốc trạng thái liên tiếp có phải cùng một ca vừa chuyển sang approved hay không
export function isJustApproved(prev, next) {
  if (!prev || !next) return false;
  if (typeof prev.caseId !== "string" || !prev.caseId || prev.caseId !== next.caseId) return false;
  if (typeof prev.workflowStatus !== "string" || !prev.workflowStatus) return false;
  return prev.workflowStatus !== "approved" && next.workflowStatus === "approved";
}

// Gọi onApproved đúng một lần mỗi khi ca hiện tại vừa được duyệt & ký
export function useJustApproved({ caseId = "", workflowStatus = "", onApproved } = {}) {
  const prevRef = useRef(null);
  const onApprovedRef = useRef(onApproved);

  useEffect(() => {
    onApprovedRef.current = onApproved;
  }, [onApproved]);

  useEffect(() => {
    const prev = prevRef.current;
    const next = { caseId, workflowStatus };
    prevRef.current = next;
    if (isJustApproved(prev, next)) {
      onApprovedRef.current?.(caseId);
    }
  }, [caseId, workflowStatus]);
}
