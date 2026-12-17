// Người ghi bền nhật ký khu quản trị xuống bảng admin_audit_log trong PostgreSQL (chỉ dùng phía server).
// Chỉ nạp module này từ tầng ứng dụng (app/admin/page.js và app/api/admin/*/route.js) để unit test không ghi DB thật.

import { lt } from "drizzle-orm";
import { db } from "../db/index.js";
import { adminAuditLog } from "../db/schema.js";
import { setAdminAuditPersister } from "./audit-memory.js";

// Thời hạn giữ nhật ký mặc định là 90 ngày (giá trị mặc định để người dùng/phòng khám xem xét và quyết định lại khi vận hành)
export const AUDIT_RETENTION_DAYS = 90;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Ghi một bản ghi nhật ký đã làm sạch vào bảng admin_audit_log và dọn các bản ghi cũ hơn AUDIT_RETENTION_DAYS
export async function persistAuditEvent(entry) {
  if (!entry || typeof entry !== "object" || typeof entry.id !== "string" || !entry.id.trim()) {
    return;
  }

  const parsedDate = entry.createdAt ? new Date(entry.createdAt) : new Date();
  const createdAt = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
  const category = entry.category === "security" ? "security" : "admin";
  const tone = entry.tone === "ok" || entry.tone === "alert" ? entry.tone : "info";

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

  const cutoffDate = new Date(Date.now() - AUDIT_RETENTION_DAYS * MS_PER_DAY);
  await db.delete(adminAuditLog).where(lt(adminAuditLog.createdAt, cutoffDate));
}

// Đăng ký hàm ghi bền vào audit-memory ngay khi tầng ứng dụng nạp module
setAdminAuditPersister(persistAuditEvent);
