// Giới hạn số lần tạo tài khoản của mỗi Quản trị viên (cửa sổ trượt, lưu trong RAM của tiến trình).
// Chặn việc phiên admin bị chiếm dụng hoặc script lỗi tạo hàng loạt tài khoản; không lưu dữ liệu nhạy cảm.

export const CREATE_ACCOUNT_WINDOW_MS = 10 * 60 * 1000;
export const CREATE_ACCOUNT_MAX_ATTEMPTS = 10;

// Lấy hoặc khởi tạo bảng đếm dùng chung trên globalThis (khóa là mã tài khoản admin)
function getAttemptStore() {
  if (!(globalThis.__troLyBacSiAdminCreateAttempts instanceof Map)) {
    globalThis.__troLyBacSiAdminCreateAttempts = new Map();
  }
  return globalThis.__troLyBacSiAdminCreateAttempts;
}

// Ghi nhận một lần thử tạo tài khoản; trả ok=false kèm số giây phải chờ nếu đã quá giới hạn
export function checkCreateAccountRateLimit(actorId, nowMs = Date.now()) {
  const key = typeof actorId === "string" && actorId ? actorId : "unknown";
  const store = getAttemptStore();
  const recent = (store.get(key) ?? []).filter((time) => nowMs - time < CREATE_ACCOUNT_WINDOW_MS);

  if (recent.length >= CREATE_ACCOUNT_MAX_ATTEMPTS) {
    store.set(key, recent);
    const retryAfterSeconds = Math.max(1, Math.ceil((recent[0] + CREATE_ACCOUNT_WINDOW_MS - nowMs) / 1000));
    return { ok: false, retryAfterSeconds };
  }

  recent.push(nowMs);
  store.set(key, recent);
  return { ok: true };
}

// Xóa toàn bộ bộ đếm (chỉ dùng trong unit test để cô lập dữ liệu)
export function clearCreateAccountAttemptsForTest() {
  globalThis.__troLyBacSiAdminCreateAttempts = new Map();
}
