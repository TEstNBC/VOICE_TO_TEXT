// Người ghi bền nhật ký khu quản trị xuống bảng admin_audit_log trong PostgreSQL (chỉ dùng phía server).
// Chỉ nạp module này từ tầng ứng dụng (app/admin/page.js và app/api/admin/*/route.js) để unit test không ghi DB thật.

import { lt } from "drizzle-orm";
import { db } from "../db/index.js";
import { adminAuditLog } from "../db/schema.js";
import { setAdminAuditPersister } from "./audit-memory.js";
import { AUDIT_RETENTION_DAYS, getAuditRetentionCutoff, shouldLogAuditFailure, shouldPruneAuditLog } from "./audit-retention.js";

export { AUDIT_RETENTION_DAYS };

// Báo lỗi ghi nhật ký bằng MỘT dòng cố định, tuyệt đối không kèm nội dung sự kiện hay thông báo lỗi của PostgreSQL
function logPersistFailureOnce() {
  const nowMs = Date.now();
  if (!shouldLogAuditFailure(globalThis.__troLyBacSiAuditFailureLoggedAt, nowMs)) return;
  globalThis.__troLyBacSiAuditFailureLoggedAt = nowMs;
  console.error("[Nhật ký quản trị] Không ghi được nhật ký xuống PostgreSQL (kiểm tra kết nối và đã chạy npm run db:push chưa).");
}

// Ghi một bản ghi nhật ký đã làm sạch vào bảng admin_audit_log; thỉnh thoảng dọn bản ghi cũ hơn AUDIT_RETENTION_DAYS.
// Mọi lỗi đều được nuốt (chỉ để lại một dòng log cố định) để không làm hỏng thao tác quản trị đang thực hiện.
export async function persistAuditEvent(entry) {
  if (!entry || typeof entry !== "object" || typeof entry.id !== "string" || !entry.id.trim()) {
    return;
  }

  const parsedDate = entry.createdAt ? new Date(entry.createdAt) : new Date();
  const createdAt = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
  const category = entry.category === "security" ? "security" : "admin";
  const tone = entry.tone === "ok" || entry.tone === "alert" ? entry.tone : "info";

  try {
    await db
      .insert(adminAuditLog)
      .values({
        id: entry.id.trim(),
        category,
        action: String(entry.action ?? "Thao tác quản trị"),
        actorEmail: String(entry.actorEmail ?? "Hệ thống"),
        actorRole: String(entry.actorRole ?? "admin"),
        targetLabel: String(entry.targetLabel ?? ""),
        detail: String(entry.detail ?? ""),
        tone,
        createdAt,
      })
      .onConflictDoNothing({ target: adminAuditLog.id });

    // Ghi mốc dọn TRƯỚC khi xóa để nhiều lần ghi đồng thời không cùng chạy lệnh dọn
    const nowMs = Date.now();
    if (shouldPruneAuditLog(globalThis.__troLyBacSiAuditPrunedAt, nowMs)) {
      globalThis.__troLyBacSiAuditPrunedAt = nowMs;
      await db.delete(adminAuditLog).where(lt(adminAuditLog.createdAt, getAuditRetentionCutoff(nowMs)));
    }
  } catch {
    logPersistFailureOnce();
  }
}

// Đăng ký hàm ghi bền vào audit-memory ngay khi tầng ứng dụng nạp module
setAdminAuditPersister(persistAuditEvent);
