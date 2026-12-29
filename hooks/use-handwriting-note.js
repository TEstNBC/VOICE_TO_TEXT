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
  // Tăng mỗi khi có thao tác của người dùng để phản hồi GET ban đầu về muộn không ghi đè savedAt
  const savedAtVersionRef = useRef(0);
  // Mỗi thao tác có mã riêng; chỉ thao tác mới nhất được cập nhật giao diện
  const runIdRef = useRef(0);

  useEffect(() => {
    caseIdRef.current = caseId;
    onLoadedRef.current = onLoaded;
  });

  // Component được gắn key theo mã ca nên mỗi ca bắt đầu với trạng thái trống; ở đây chỉ hỏi server ca này đã có bản lưu chưa (chỉ lấy mốc thời gian để hiển thị)
  useEffect(() => {
    if (!caseId) return undefined;
    let cancelled = false;
    const versionAtStart = savedAtVersionRef.current;
    callNoteApi(`${API_URL}?caseId=${encodeURIComponent(caseId)}`).then(({ ok, data }) => {
      if (cancelled || !ok) return;
      // Đã có lưu/xóa/mở sau khi GET này được gửi thì bỏ qua mốc thời gian cũ
      if (savedAtVersionRef.current !== versionAtStart) return;
      setSavedAt(data?.note?.updatedAt ?? "");
    });
    return () => {
      cancelled = true;
    };
  }, [caseId]);

  // Chạy một thao tác với khóa nút, chỉ áp dụng kết quả nếu vẫn đúng ca và là thao tác mới nhất
  const run = useCallback(async (action) => {
    const startedCaseId = caseIdRef.current;
    const runId = ++runIdRef.current;
    savedAtVersionRef.current += 1;
    setIsBusy(true);
    setMessage("");
    const outcome = await action(startedCaseId);
    const result = outcome.result;
    const isLatest = runIdRef.current === runId;
    // Thao tác cũ hơn không được tắt trạng thái bận của thao tác mới hơn
    if (isLatest) setIsBusy(false);
    // Đã đổi ca giữa chừng hoặc có thao tác mới hơn thì không hiện thông báo/kết quả của thao tác cũ
    if (caseIdRef.current !== startedCaseId || !isLatest) return result;
    if (!result.ok) setMessage(result.data?.error || "Không thực hiện được lúc này.");
    else outcome.apply?.();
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
        return {
          result,
          apply: () => {
            setSavedAt(result.data.updatedAt ?? "");
            setMessage("Đã lưu văn bản.");
          },
        };
      }),
    [run]
  );

  const open = useCallback(
    () =>
      run(async (id) => {
        const result = await callNoteApi(`${API_URL}?caseId=${encodeURIComponent(id)}`);
        const note = result.ok ? result.data?.note : null;
        return {
          result,
          apply: () => {
            if (note) {
              onLoadedRef.current?.(note.text);
              setSavedAt(note.updatedAt ?? "");
              setMessage("Đã mở bản đã lưu, hãy rà soát lại.");
            } else {
              setSavedAt("");
              setMessage("Ca này chưa có bản đã lưu.");
            }
          },
        };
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
        return {
          result,
          apply: () => {
            setSavedAt("");
            setMessage("Đã xóa bản đã lưu.");
          },
        };
      }),
    [run]
  );

  return { savedAt, isBusy, message, save, open, remove };
}
