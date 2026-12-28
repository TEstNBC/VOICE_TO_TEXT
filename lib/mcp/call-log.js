// Tầng PostgreSQL cho connector MCP: ghi nhật ký metadata mcp_call (giữ 30 ngày) và đọc lại vai user theo claims.sub.
// Chỉ nạp từ app/api/mcp/route.js; unit test tiêm hàm giả nên không chạm DB thật.

import { randomUUID } from "node:crypto";
import { eq, lt } from "drizzle-orm";
import { db } from "../db/index.js";
import { mcpCall, user as userTable } from "../db/schema.js";
import { hasIntervalElapsed } from "../admin/audit-retention.js";

// Hằng riêng cho nhật ký MCP (không dùng AUDIT_RETENTION_DAYS của nhật ký quản trị)
export const MCP_CALL_RETENTION_DAYS = 30;
const PRUNE_INTERVAL_MS = 60 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MAX_ID_LEN = 128;

// Mốc dọn: bản ghi cũ hơn 30 ngày sẽ bị xoá
export function getMcpCallCutoff(nowMs, retentionDays = MCP_CALL_RETENTION_DAYS) {
  return new Date(nowMs - retentionDays * MS_PER_DAY);
}

// Chỉ giữ đúng các khoá metadata cho phép, cắt độ dài để không ai nhét nội dung vào cột chữ
export function toMcpCallRow(entry, now = new Date()) {
  const clip = (value, max) => String(value ?? "").slice(0, max);
  const duration = Number(entry?.durationMs);
  return {
    id: `mcp_${randomUUID()}`,
    userId: clip(entry?.userId, MAX_ID_LEN),
    tool: clip(entry?.tool, 64),
    caseRef: clip(entry?.caseRef, 16),
    status: clip(entry?.status, 16),
    durationMs: Number.isFinite(duration) ? Math.max(0, Math.min(Math.round(duration), 2_147_483_647)) : 0,
    createdAt: now,
  };
}

// Ghi một dòng mcp_call; thỉnh thoảng (tối đa 1 lần/giờ) dọn dòng cũ hơn 30 ngày. Lỗi được nuốt, không log nội dung.
export async function logMcpCall(entry, { dbClient = db } = {}) {
  try {
    await dbClient.insert(mcpCall).values(toMcpCallRow(entry));
  } catch {
    return;
  }

  const nowMs = Date.now();
  if (!hasIntervalElapsed(globalThis.__troLyBacSiMcpPrunedAt, nowMs, PRUNE_INTERVAL_MS)) return;
  globalThis.__troLyBacSiMcpPrunedAt = nowMs;
  try {
    await purgeOldMcpCalls({ dbClient, nowMs });
  } catch {
    // Bỏ qua có chủ ý: bản ghi cũ chỉ tồn tại lâu thêm tới lần dọn sau
  }
}

// Xoá mọi dòng mcp_call cũ hơn 30 ngày; trả số dòng đã xoá (dùng cả trong lệnh dọn định kỳ npm run temp:purge)
export async function purgeOldMcpCalls({ dbClient = db, nowMs = Date.now() } = {}) {
  const rows = await dbClient
    .delete(mcpCall)
    .where(lt(mcpCall.createdAt, getMcpCallCutoff(nowMs)))
    .returning({ id: mcpCall.id });
  return rows.length;
}

// Đọc lại user theo claims.sub ở MỖI request (không tin vai ghi trong token); trả { id, role } hoặc null
export async function loadDoctorUser(sub, { dbClient = db } = {}) {
  if (typeof sub !== "string" || !sub.trim() || sub.length > MAX_ID_LEN) return null;
  const rows = await dbClient
    .select({ id: userTable.id, role: userTable.role })
    .from(userTable)
    .where(eq(userTable.id, sub))
    .limit(1);
  const found = rows[0];
  if (!found || found.role !== "doctor") return null;
  return { id: found.id, role: found.role };
}
