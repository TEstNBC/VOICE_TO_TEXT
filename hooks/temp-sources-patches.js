// Hằng và hàm thuần dựng "patch" trạng thái cho use-temp-sources.js (không có hiệu ứng phụ, không gọi mạng).
// formatApiError được truyền vào để câu 503 cố định vẫn nằm trong hook.

export const EMPTY_CASE = {
  sources: [], loadStatus: "idle", snapshot: null, busy: "", progress: null, message: "", errorMessage: "",
};
export const ERR_CLEANUP = "Có thể còn phần gửi dở trên máy chủ, hãy bấm Xoá bản lưu tạm.";
export const MIN_EXPIRY_REFRESH_MS = 60_000;

// Patch khi GET lại sau lúc lưu bị lỗi
export function buildSaveGetFailPatch({ sendRes, getRes, formatApiError }) {
  return {
    loadStatus: "error", snapshot: null, busy: "", progress: null,
    errorMessage: !sendRes.ok && !sendRes.cleaned ? ERR_CLEANUP : formatApiError(getRes.status, getRes.data?.error),
  };
}

// Patch khi lưu xong và GET lại thành công
export function buildSaveDonePatch({ sendRes, sources, snapped, formatApiError }) {
  const donePatch = sendRes.ok
    ? { snapshot: sources.length > 0 ? snapped : null, message: "", errorMessage: "" }
    : {
        snapshot: null,
        message: sendRes.cleaned && sendRes.stopped ? "Đã dừng và xoá bản lưu tạm." : "",
        errorMessage: !sendRes.cleaned ? ERR_CLEANUP : sendRes.stopped ? "" : formatApiError(sendRes.status, sendRes.error),
      };
  return { sources, loadStatus: "ready", busy: "", progress: null, ...donePatch };
}

// Patch khi GET lại sau lúc xoá bị lỗi
export function buildRemoveGetFailPatch({ delRes, getRes, formatApiError }) {
  return {
    loadStatus: "error", busy: "",
    errorMessage: delRes.ok ? formatApiError(getRes.status, getRes.data?.error) : formatApiError(delRes.status, delRes.data?.error),
  };
}

// Patch khi xoá xong và GET lại thành công
export function buildRemoveDonePatch({ prev, delRes, sources, formatApiError }) {
  return {
    sources, loadStatus: "ready", busy: "",
    snapshot: delRes.ok || sources.length === 0 ? null : prev.snapshot,
    message: delRes.ok ? "Đã xoá bản lưu tạm." : "",
    errorMessage: delRes.ok ? "" : formatApiError(delRes.status, delRes.data?.error),
  };
}

// Patch khi tải metadata của ca (loadCase) thành công
export function buildLoadReadyPatch(prev, sources) {
  return { sources, loadStatus: "ready", snapshot: sources.length === 0 ? null : prev.snapshot, errorMessage: "" };
}
