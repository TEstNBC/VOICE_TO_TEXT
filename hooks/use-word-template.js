"use client";

// Tải các phần của file mẫu Word (GET /api/mau-word) đúng một lần cho cả trang.
// Chỉ giữ lại khi tải thành công; lỗi không được cache nên mở lại hoặc bấm "Thử lại" là tải lại.

import { useEffect, useSyncExternalStore } from "react";

// Giữ ?v=badt để trình duyệt tải đúng phiên bản mẫu BADT thay vì bản cũ trong bộ nhớ đệm (max-age)
const TEMPLATE_URL = "/api/mau-word?v=badt";
const TIMEOUT_MS = 30000;
const INITIAL = { status: "loading", template: null, error: "" };

let snapshot = INITIAL;
let isRequesting = false;
const listeners = new Set();

function publish(next) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function fetchTemplate() {
  const response = await fetch(TEMPLATE_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (response.status === 401) throw new Error("Phiên đăng nhập đã hết. Hãy đăng nhập lại.");
  if (!response.ok) throw new Error("Máy chủ chưa trả được tờ mẫu Word.");
  const template = await response.json().catch(() => null);
  if (typeof template?.documentXml !== "string") throw new Error("Dữ liệu tờ mẫu Word không đúng.");
  return template;
}

// Nhiều nơi gọi cùng lúc vẫn chỉ có một lượt tải
function loadTemplate() {
  if (isRequesting || snapshot.status === "ready") return;
  isRequesting = true;
  if (snapshot !== INITIAL) publish(INITIAL);
  fetchTemplate()
    .then((template) => publish({ status: "ready", template, error: "" }))
    .catch((error) => {
      // Lỗi mạng của trình duyệt là tiếng Anh nên thay bằng câu dễ hiểu
      const isOwnMessage = error?.constructor === Error;
      publish({ status: "error", template: null, error: isOwnMessage ? error.message : "Không kết nối được máy chủ." });
    })
    .finally(() => { isRequesting = false; });
}

// Trả về { status: "loading" | "ready" | "error", template, error, retry }
export function useWordTemplate() {
  const state = useSyncExternalStore(subscribe, () => snapshot, () => INITIAL);
  useEffect(() => { loadTemplate(); }, []);
  return { ...state, retry: loadTemplate };
}
