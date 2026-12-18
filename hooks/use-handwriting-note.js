"use client";

// Hook lưu/mở/xóa văn bản chữ viết tay của bác sĩ qua /api/ghi-chu-viet-tay (bản đã lưu theo từng mã ca).
// Nhận { caseId, onLoaded(text) }; tự hỏi trạng thái "đã lưu chưa" khi đổi ca và bỏ qua kết quả muộn của ca cũ.

import { useCallback, useEffect, useRef, useState } from "react";

const API_URL = "/api/ghi-chu-viet-tay";
const JSON_HEADERS = { "Content-Type": "application/json" };

// Gọi API và trả { ok, data }; lỗi mạng hoặc phản hồi hỏng được gom thành thông báo chung
async function callNoteApi(url, options) {
  try {
    const response = await fetch(url, options);
    const data = await response.json().catch(() => ({}));
    return { ok: response.ok, data };
  } catch {
    return { ok: false, data: { error: "Không kết nối được tới máy chủ." } };
  }
}

// Quản lý trạng thái bản đã lưu của ca hiện tại: savedAt, đang bận, thông báo kết quả
export function useHandwritingNote({ caseId, onLoaded }) {
  const [savedAt, setSavedAt] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState("");
  const caseIdRef = useRef(caseId);
  const onLoadedRef = useRef(onLoaded);

  useEffect(() => {
    caseIdRef.current = caseId;
    onLoadedRef.current = onLoaded;
  });

  // Component được gắn key theo mã ca nên mỗi ca bắt đầu với trạng thái trống; ở đây chỉ hỏi server ca này đã có bản lưu chưa (chỉ lấy mốc thời gian để hiển thị)
  useEffect(() => {
    if (!caseId) return undefined;
    let cancelled = false;
    callNoteApi(`${API_URL}?caseId=${encodeURIComponent(caseId)}`).then(({ ok, data }) => {
      if (!cancelled && ok) setSavedAt(data?.note?.updatedAt ?? "");
    });
    return () => {
      cancelled = true;
    };
  }, [caseId]);

  // Chạy một thao tác với khóa nút, bỏ kết quả nếu bác sĩ đã đổi sang ca khác giữa chừng
  const run = useCallback(async (action) => {
    const startedCaseId = caseIdRef.current;
    setIsBusy(true);
    setMessage("");
    const result = await action(startedCaseId);
    setIsBusy(false);
    // Đã đổi ca giữa chừng thì không hiện thông báo của ca cũ
    if (caseIdRef.current !== startedCaseId) return result;
    if (!result.ok) setMessage(result.data?.error || "Không thực hiện được lúc này.");
    return result;
  }, []);

  const save = useCallback(
    ({ text, fileCount, provider }) =>
      run(async (id) => {
        const result = await callNoteApi(API_URL, {
          method: "PUT",
          headers: JSON_HEADERS,
          body: JSON.stringify({ caseId: id, text, fileCount, provider }),
        });
        if (result.ok) {
          setSavedAt(result.data.updatedAt);
          setMessage("Đã lưu văn bản.");
        }
        return result;
      }),
    [run]
  );

  const open = useCallback(
    () =>
      run(async (id) => {
        const result = await callNoteApi(`${API_URL}?caseId=${encodeURIComponent(id)}`);
        if (result.ok && result.data?.note) {
          onLoadedRef.current?.(result.data.note.text);
          setMessage("Đã mở bản đã lưu, hãy rà soát lại.");
        } else if (result.ok) {
          setSavedAt("");
          setMessage("Ca này chưa có bản đã lưu.");
        }
        return result;
      }),
    [run]
  );

  const remove = useCallback(
    () =>
      run(async (id) => {
        const result = await callNoteApi(API_URL, {
          method: "DELETE",
          headers: JSON_HEADERS,
          body: JSON.stringify({ caseId: id }),
        });
        if (result.ok) {
          setSavedAt("");
          setMessage("Đã xóa bản đã lưu.");
        }
        return result;
      }),
    [run]
  );

  return { savedAt, isBusy, message, save, open, remove };
}
