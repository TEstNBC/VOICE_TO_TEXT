"use client";

// Giữ câu hỏi xác nhận đang chờ bác sĩ trả lời ngay trên trang (thay window.confirm làm treo trang).
// Câu hỏi gắn với mã ca: đổi ca thì câu hỏi cũ tự ẩn, không áp nhầm sang ca khác.

import { useCallback, useState } from "react";
import { getConfirmQuestion } from "@/lib/review/confirm-questions";

export function useInlineConfirm(caseId) {
  const [pending, setPending] = useState(null);
  const visible = pending && pending.caseId === caseId ? pending : null;
  const clear = useCallback(() => setPending(null), []);

  // Trả true nếu phải dừng để hỏi (đã hiện hộp hỏi), false nếu được làm tiếp.
  // confirmed === true chỉ khi bác sĩ vừa bấm "Tiếp tục" (onClick truyền event nên phải so sánh đúng true)
  const shouldAsk = useCallback((action, context, confirmed) => {
    if (confirmed === true) return false;
    const question = getConfirmQuestion(action, context);
    if (!question) return false;
    setPending({ caseId, action, question });
    return true;
  }, [caseId]);

  // Bác sĩ bấm "Tiếp tục": đóng hộp rồi chạy lại đúng thao tác với trạng thái mới nhất của trang
  function runConfirmed(handlers) {
    const action = visible?.action;
    setPending(null);
    handlers[action]?.(true);
  }

  return { pending: visible, clear, shouldAsk, runConfirmed };
}
