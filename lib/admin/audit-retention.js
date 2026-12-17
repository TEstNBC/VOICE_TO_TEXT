// Hàm thuần về thời hạn giữ và nhịp dọn nhật ký quản trị (không nạp database nên unit test được).
// Dùng bởi lib/admin/audit-persist.js phía server.

// Thời hạn giữ nhật ký mặc định là 90 ngày (giá trị mặc định để người dùng/phòng khám xem xét và quyết định lại khi vận hành)
export const AUDIT_RETENTION_DAYS = 90;
// Chỉ dọn bản ghi cũ tối đa 1 lần mỗi giờ thay vì sau mỗi lần ghi (bảng có index created_at nhưng vẫn thừa nếu ghi dày)
export const AUDIT_PRUNE_INTERVAL_MS = 60 * 60 * 1000;
// Dòng log báo lỗi ghi nhật ký tối đa 1 lần mỗi phút để không làm ngập log khi PostgreSQL đang tắt
export const AUDIT_FAILURE_LOG_INTERVAL_MS = 60 * 1000;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Đã đủ thời gian chờ kể từ lần trước chưa; chưa có mốc trước, mốc không hợp lệ hoặc đồng hồ lùi thì coi là đã đủ
export function hasIntervalElapsed(lastMs, nowMs, intervalMs) {
  if (typeof lastMs !== "number" || !Number.isFinite(lastMs)) return true;
  if (nowMs < lastMs) return true;
  return nowMs - lastMs >= intervalMs;
}

// Có nên chạy lệnh dọn bản ghi cũ ở lần ghi này không
export function shouldPruneAuditLog(lastPrunedAtMs, nowMs) {
  return hasIntervalElapsed(lastPrunedAtMs, nowMs, AUDIT_PRUNE_INTERVAL_MS);
}

// Có nên in dòng log báo lỗi ghi nhật ký ở lần lỗi này không
export function shouldLogAuditFailure(lastLoggedAtMs, nowMs) {
  return hasIntervalElapsed(lastLoggedAtMs, nowMs, AUDIT_FAILURE_LOG_INTERVAL_MS);
}

// Mốc thời gian: bản ghi cũ hơn mốc này sẽ bị dọn
export function getAuditRetentionCutoff(nowMs, retentionDays = AUDIT_RETENTION_DAYS) {
  return new Date(nowMs - retentionDays * MS_PER_DAY);
}
