// Tầng nghiệp vụ giám sát chuỗi agent cho khu quản trị (/admin).
// Kiểm tra quyền quản trị trước mọi truy vấn DB và chuẩn hóa lỗi DB về HTTP 503.

import { checkAdminAuth } from "./request-validator.js";
import { recordAdminAuditEvent } from "./audit-memory.js";
import { summarizeAgentMonitor } from "./agent-monitor.js";

const MONITOR_DB_ERROR = "Không thể tải dữ liệu giám sát chuỗi agent.";

// Tải và tổng hợp số liệu giám sát chuỗi agent cho tài khoản có vai trò admin
export async function getAgentMonitorForUser({ actor, deps } = {}) {
  const authCheck = checkAdminAuth(actor);
  if (!authCheck.ok) {
    if (authCheck.status === 403) {
      recordAdminAuditEvent({
        action: "Chặn truy cập giám sát chuỗi agent (/admin)",
        actorEmail: typeof actor?.email === "string" ? actor.email : String(actor?.id ?? "Không rõ"),
        targetLabel: "/api/admin/agent-monitor",
        detail: "Tài khoản không có quyền Quản trị viên (HTTP 403)",
        tone: "alert",
      });
    }
    return { status: authCheck.status, body: { error: authCheck.error } };
  }

  try {
    const queryFn =
      typeof deps?.queryAgentMonitorRows === "function"
        ? deps.queryAgentMonitorRows
        : (await import("./agent-monitor-queries.js")).queryAgentMonitorRows;
    const rows = await queryFn();
    return { status: 200, body: summarizeAgentMonitor(rows) };
  } catch {
    return { status: 503, body: { error: MONITOR_DB_ERROR } };
  }
}
