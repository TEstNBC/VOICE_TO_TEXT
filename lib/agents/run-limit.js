// Giới hạn mỗi bác sĩ chỉ có 1 lượt chạy chuỗi agent đang chạy (mỗi lượt tốn tiền gọi model).
// HẠN CHẾ: trạng thái nằm trong bộ nhớ của MỘT tiến trình server. Nếu chạy nhiều tiến trình/nhiều máy
// (cluster, nhiều instance sau load balancer) thì mỗi tiến trình có Map riêng, giới hạn không còn đúng;
// khi đó cần chuyển sang khóa dùng chung (ví dụ bảng PostgreSQL hoặc advisory lock).
// Không lưu nội dung khám, chỉ giữ userId và thời điểm lấy khóa.

// Khóa giữ quá thời gian này coi như đã nhả để không kẹt vĩnh viễn (ví dụ tiến trình lỗi giữa chừng)
export const RUN_LOCK_TTL_MS = 5 * 60 * 1000;

// userId -> { token, acquiredAt }
const activeRuns = new Map();
let tokenCounter = 0;

// Thử lấy khóa chạy cho bác sĩ; trả hàm release nếu được, null nếu đang có lượt khác còn hạn
export function tryAcquireRun(userId, now = Date.now(), ttlMs = RUN_LOCK_TTL_MS) {
  if (userId === undefined || userId === null || String(userId).trim() === "") return null;
  const key = String(userId);
  const nowMs = typeof now === "number" && Number.isFinite(now) ? now : Date.now();

  const existing = activeRuns.get(key);
  if (existing && nowMs - existing.acquiredAt < ttlMs) {
    return null;
  }

  tokenCounter += 1;
  const token = tokenCounter;
  activeRuns.set(key, { token, acquiredAt: nowMs });

  let released = false;
  // Chỉ nhả khóa nếu khóa hiện tại vẫn là của chính lượt này (release cũ không nhả khóa lượt mới)
  return function release() {
    if (released) return;
    released = true;
    const current = activeRuns.get(key);
    if (current && current.token === token) {
      activeRuns.delete(key);
    }
  };
}

// Chỉ dùng trong test: xóa toàn bộ trạng thái khóa
export function resetRunLimitsForTest() {
  activeRuns.clear();
}
