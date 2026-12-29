// Tín hiệu "tải lại bản nháp Claude" trong cùng trang: nơi vừa soạn xong (nút FPT) phát,
// hook useClaudeDraft ở tab "Nháp từ Claude" nghe và gọi lại đúng cơ chế tải có sẵn (loadCase).
// Chỉ mang mã ca, không mang nội dung khám.

export const CLAUDE_DRAFT_REFRESH_EVENT = "claude-draft:refresh";

// Phát tín hiệu cho mã ca; bỏ qua êm nếu chạy ngoài trình duyệt
export function requestClaudeDraftRefresh(caseId, target = globalThis.window) {
  if (!target || typeof target.dispatchEvent !== "function" || typeof CustomEvent !== "function") return false;
  target.dispatchEvent(new CustomEvent(CLAUDE_DRAFT_REFRESH_EVENT, { detail: { caseId: String(caseId ?? "") } }));
  return true;
}
