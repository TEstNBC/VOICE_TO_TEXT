// Giao tiếp với /api/nhap-claude từ trình duyệt và tách các đoạn chữ chưa chắc cần tô vàng bằng <mark>.
// Chuẩn hoá mọi kết quả gọi mạng về { ok, status, data }; lỗi kết nối luôn trả câu cố định, không lộ chi tiết hệ thống.

import { extractUncertainOcrItems } from "../ocr/uncertain-markers.js";

const CLAUDE_DRAFT_API_URL = "/api/nhap-claude";
const JSON_HEADERS = { "Content-Type": "application/json" };
const NETWORK_ERROR_MESSAGE = "Không kết nối được tới máy chủ.";
const DEFAULT_LOAD_ERROR = "Chưa kiểm tra được nháp từ Claude.";
const DEFAULT_PATCH_ERROR = "Chưa xử lý được bản nháp từ Claude lúc này, vui lòng thử lại.";
const DEFAULT_DELETE_ERROR = "Chưa xoá được bản nháp từ Claude lúc này.";

// Gọi fetchImpl và chuẩn hoá phản hồi JSON về { ok, status, data }
async function requestClaudeDraftApi(url, options, fetchImpl, fallbackError) {
  try {
    const response = await fetchImpl(url, options);
    const raw = await response.json().catch(() => null);
    const data = raw && typeof raw === "object" ? raw : {};
    if (!response.ok) {
      const error = typeof data.error === "string" && data.error.trim() ? data.error : fallbackError;
      return { ok: false, status: response.status, data: { ...data, error } };
    }
    return { ok: true, status: response.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: NETWORK_ERROR_MESSAGE } };
  }
}

// Tải bản nháp Claude hiện có (cho_duyet hoặc da_nhan) của một ca khám
export async function fetchClaudeDraft({ caseId, fetchImpl = fetch } = {}) {
  const url = `${CLAUDE_DRAFT_API_URL}?caseId=${encodeURIComponent(caseId ?? "")}`;
  const res = await requestClaudeDraftApi(url, { method: "GET", cache: "no-store" }, fetchImpl, DEFAULT_LOAD_ERROR);
  if (!res.ok) return res;
  const draft = res.data.draft && typeof res.data.draft === "object" ? res.data.draft : null;
  return { ok: true, status: res.status, data: { ...res.data, draft } };
}

// Đánh dấu trạng thái bản nháp Claude theo đúng mã ca và id bản nháp đang xem
export async function patchClaudeDraft({ caseId, id, status, fetchImpl = fetch } = {}) {
  return requestClaudeDraftApi(
    CLAUDE_DRAFT_API_URL,
    {
      method: "PATCH",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        caseId: String(caseId ?? ""),
        id: String(id ?? ""),
        status: String(status ?? ""),
      }),
    },
    fetchImpl,
    DEFAULT_PATCH_ERROR
  );
}

// Xoá bản nháp Claude: có id thì chỉ xoá đúng bản đang xem (nút Bỏ), không có id thì xoá của cả ca (khi duyệt)
export async function removeClaudeDraft({ caseId, id, fetchImpl = fetch } = {}) {
  const payload = { caseId: String(caseId ?? "") };
  if (id !== undefined && id !== null && String(id) !== "") {
    payload.id = String(id);
  }
  return requestClaudeDraftApi(
    CLAUDE_DRAFT_API_URL,
    {
      method: "DELETE",
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    },
    fetchImpl,
    DEFAULT_DELETE_ERROR
  );
}

// Tách văn bản nháp thành mảng { text, uncertain } theo thẻ chưa chắc ([?], [...?], [không rõ...]) để tô vàng an toàn
export function splitUncertainParts(text) {
  if (typeof text !== "string" || text.length === 0) return [];
  const items = extractUncertainOcrItems(text);
  if (items.length === 0) return [{ text, uncertain: false }];

  const parts = [];
  let cursor = 0;
  for (const item of items) {
    if (item.startIndex > cursor) {
      parts.push({ text: text.slice(cursor, item.startIndex), uncertain: false });
    }
    if (item.endIndex > item.startIndex) {
      parts.push({ text: text.slice(item.startIndex, item.endIndex), uncertain: true });
    }
    cursor = Math.max(cursor, item.endIndex);
  }
  if (cursor < text.length) {
    parts.push({ text: text.slice(cursor), uncertain: false });
  }
  return parts;
}
