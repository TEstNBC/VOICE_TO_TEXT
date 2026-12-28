// Hàm thuần quyết định có cần hỏi bác sĩ xác nhận trước một thao tác trên bản nháp hay không.
// Trả về câu hỏi (giữ nguyên chữ như hộp window.confirm cũ) hoặc null nếu không cần hỏi.

const MERGE_QUESTION = "Gộp lại sẽ thay thế bản nháp hiện có (kể cả phần bạn đã sửa). Tiếp tục?";
const RESTART_QUESTION = "Ghép lại từ đầu sẽ thay toàn bộ bản nháp hiện có, kể cả phần bạn đã sửa. Tiếp tục?";

// action: "merge" (Gộp bằng AI) | "agent" (chuỗi agent) | "submit" (chốt để duyệt) | "restart" (ghép lại từ đầu)
export function getConfirmQuestion(action, { isPaused = false, pendingCount = 0 } = {}) {
  // Ô bác sĩ đã sửa luôn được giữ; chỉ khi nháp mất cấu trúc mục thì gộp mới thay cả bản nên cần hỏi
  if (action === "merge" || action === "agent") return isPaused ? MERGE_QUESTION : null;
  if (action === "submit") {
    return pendingCount > 0 ? `Còn ${pendingCount} mục có bản mới từ nguồn mà bạn chưa chọn. Vẫn chốt và giữ chữ hiện có?` : null;
  }
  // Ghép lại từ đầu luôn bỏ phần đã sửa nên luôn hỏi
  if (action === "restart") return RESTART_QUESTION;
  return null;
}
