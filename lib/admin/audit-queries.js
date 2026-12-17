// Truy vấn đọc nhật ký quản trị từ bảng admin_audit_log (PostgreSQL), tách riêng khỏi admin-queries.js
// để file đó không vượt giới hạn 200 dòng. Chỉ chọn cột tường minh, không có mật khẩu hay nội dung khám.

import { desc } from "drizzle-orm";
import { db } from "../db/index.js";
import { adminAuditLog } from "../db/schema.js";

// Truy vấn 40 sự kiện nhật ký quản trị & cảnh báo 403 mới nhất từ bảng admin_audit_log (chọn tường minh từng cột)
export async function queryAdminAuditEvents() {
  const rows = await db
    .select({
      id: adminAuditLog.id,
      category: adminAuditLog.category,
      action: adminAuditLog.action,
      actorEmail: adminAuditLog.actorEmail,
      actorRole: adminAuditLog.actorRole,
      targetLabel: adminAuditLog.targetLabel,
      detail: adminAuditLog.detail,
      tone: adminAuditLog.tone,
      createdAt: adminAuditLog.createdAt,
    })
    .from(adminAuditLog)
    .orderBy(desc(adminAuditLog.createdAt))
    .limit(40);

  return rows.map((row) => ({
    ...row,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : new Date(row.createdAt).toISOString(),
  }));
}
