import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

// Nhật ký metadata mỗi lần Claude gọi công cụ qua connector MCP (/api/mcp), giữ 30 ngày rồi tự dọn.
// TUYỆT ĐỐI không lưu nội dung khám, ảnh, lời thoại, bản nháp, token hay tham số gọi; chỉ mã ca dạng CA-xxx.
// Không gắn khóa ngoại tới user để vẫn ghi được vết khi token hợp lệ nhưng tài khoản đã bị xoá.
export const mcpCall = pgTable(
  "mcp_call",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    tool: text("tool").notNull(),
    caseRef: text("case_ref").notNull().default(""),
    status: text("status").notNull(),
    durationMs: integer("duration_ms").notNull().default(0),
    createdAt: timestamp("created_at").notNull(),
  },
  (table) => [
    index("mcp_call_created_at_idx").on(table.createdAt),
    index("mcp_call_user_created_at_idx").on(table.userId, table.createdAt),
    // status chỉ nhận các mã cố định do lib/mcp/guard.js đặt
    check(
      "mcp_call_status_check",
      sql`${table.status} in ('ok', 'missing', 'invalid', 'forbidden', 'not_found', 'not_doctor', 'rate_limited', 'error')`
    ),
  ]
);
