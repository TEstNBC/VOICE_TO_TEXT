"use client";

// Giữ câu hỏi xác nhận đang chờ bác sĩ trả lời ngay trên trang (tránh hộp xác nhận mặc định làm treo trang).
// Câu hỏi gắn với mã ca: đổi ca thì câu hỏi cũ tự ẩn, không áp nhầm sang ca khác.

import { useCallback, useRef, useState } from "react";
import { getConfirmQuestion, mustAsk, visibleFor } from "@/lib/review/confirm-questions";

export function useInlineConfirm(caseId) {
  const [pending, setPending] = useState(null);
  const agreedRef = useRef(null); // câu hỏi bác sĩ vừa bấm "Tiếp tục"
  const visible = visibleFor(pending, caseId);
  const clear = useCallback(() => setPending(null), []);

  // Trả true nếu phải dừng để hỏi (đã hiện hộp hỏi), false nếu được làm tiếp.
  // confirmed chỉ tính khi đúng bằng true (onClick truyền event vào), xem isConfirmed
  const shouldAsk = useCallback((action, context, confirmed) => {
    const question = getConfirmQuestion(action, context);
    if (!mustAsk({ question, confirmed, agreedQuestion: agreedRef.current })) return false;
    setPending({ caseId, action, question });
    return true;
  }, [caseId]);

  // Bác sĩ bấm "Tiếp tục": đóng hộp rồi chạy lại đúng thao tác với trạng thái mới nhất của trang;
  // nếu câu hỏi tính lại khác câu đã đồng ý thì shouldAsk sẽ hiện lại hộp với câu mới
  function runConfirmed(handlers) {
    const action = visible?.action;
    agreedRef.current = visible?.question ?? null;
    setPending(null);
    try {
      handlers[action]?.(true);
    } finally {
      agreedRef.current = null;
    }
  }

  return { pending: visible, clear, shouldAsk, runConfirmed };
}
