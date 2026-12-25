import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// Lưu 4 bảng xác thực Better Auth, bảng nhật ký quản trị admin_audit_log, bảng handwriting_note (văn bản chữ viết tay bác sĩ chủ động bấm Lưu), 2 bảng metadata vận hành agent_run, agent_step và bảng case_source_temp (kho nguồn ca khám lưu tạm tối đa 72 giờ đã mã hóa)

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  // Vai trò tài khoản: "doctor" hoặc "admin"
  role: text("role").notNull().default("doctor"),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Bảng nhật ký khu quản trị & cảnh báo 403 (không gắn khóa ngoại tới user để giữ vết ngay cả khi tài khoản bị xóa; không lưu mật khẩu hay dữ liệu khám)
export const adminAuditLog = pgTable(
  "admin_audit_log",
  {
    id: text("id").primaryKey(),
    category: text("category").notNull(),
    action: text("action").notNull(),
    actorEmail: text("actor_email").notNull(),
    actorRole: text("actor_role").notNull(),
    targetLabel: text("target_label").notNull().default(""),
    detail: text("detail").notNull().default(""),
    tone: text("tone").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("admin_audit_log_created_at_idx").on(table.createdAt)]
);

// Văn bản đã đọc từ ghi chú viết tay do bác sĩ chủ động bấm Lưu: mỗi bác sĩ một bản cho mỗi mã ca (lưu lại thì ghi đè).
// Không lưu ảnh/PDF gốc, không lưu tên tệp; xóa tài khoản bác sĩ thì xóa luôn các bản đã lưu.
export const handwritingNote = pgTable(
  "handwriting_note",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    caseId: text("case_id").notNull(),
    text: text("text").notNull(),
    fileCount: integer("file_count").notNull().default(0),
    provider: text("provider").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [uniqueIndex("handwriting_note_user_case_idx").on(table.userId, table.caseId)]
);

// Metadata vận hành cho mỗi lần chạy chuỗi agent (chỉ mã trạng thái, thời gian, mã lỗi ngắn; tuyệt đối không lưu nội dung khám hay bản nháp)
export const agentRun = pgTable(
  "agent_run",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    caseRef: text("case_ref").notNull(),
    status: text("status").notNull(),
    degraded: boolean("degraded").notNull().default(false),
    totalMs: integer("total_ms").notNull().default(0),
    errorCode: text("error_code").notNull().default(""),
    startedAt: timestamp("started_at").notNull(),
    finishedAt: timestamp("finished_at").notNull(),
  },
  (table) => [
    index("agent_run_user_started_at_idx").on(table.userId, table.startedAt),
    // status chỉ nhận: done | failed | blocked | timeout
    check("agent_run_status_check", sql`${table.status} in ('done', 'failed', 'blocked', 'timeout')`),
  ]
);

// Metadata vận hành cho từng bước A1..A5 thuộc một agent_run (không lưu văn bản đầu vào/đầu ra của model)
export const agentStep = pgTable(
  "agent_step",
  {
    id: text("id").primaryKey(),
    runId: text("run_id")
      .notNull()
      .references(() => agentRun.id, { onDelete: "cascade" }),
    stepName: text("step_name").notNull(),
    status: text("status").notNull(),
    modelId: text("model_id").notNull().default(""),
    promptVersion: text("prompt_version").notNull().default(""),
    attempts: integer("attempts").notNull().default(0),
    durationMs: integer("duration_ms").notNull().default(0),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    errorCode: text("error_code").notNull().default(""),
  },
  (table) => [
    index("agent_step_run_id_idx").on(table.runId),
    // Mỗi bước A1..A5 chỉ có một dòng cho mỗi lần chạy
    uniqueIndex("agent_step_run_step_idx").on(table.runId, table.stepName),
    // status chỉ nhận: ok | failed | blocked | timeout | skipped; stepName chỉ nhận A1..A5
    check("agent_step_status_check", sql`${table.status} in ('ok', 'failed', 'blocked', 'timeout', 'skipped')`),
    check("agent_step_name_check", sql`${table.stepName} in ('A1', 'A2', 'A3', 'A4', 'A5')`),
  ]
);

// Kiểu cột nhị phân bytea của PostgreSQL dùng để lưu nội dung đã mã hóa cho kho tạm
const bytea = customType({
  dataType() {
    return "bytea";
  },
});

// Kho lưu tạm nguồn ca khám (ảnh ghi chú, phiếu XN, lời thoại) tối đa 72 giờ, nội dung mã hóa AES-256-GCM; Node tự đặt giờ để tránh lệch múi giờ DB
export const caseSourceTemp = pgTable(
  "case_source_temp",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    caseId: text("case_id").notNull(),
    kind: text("kind").notNull(),
    seq: integer("seq").notNull(),
    mime: text("mime").notNull(),
    byteSize: integer("byte_size").notNull(),
    data: bytea("data").notNull(),
    createdAt: timestamp("created_at").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
  },
  (table) => [
    uniqueIndex("case_source_temp_user_case_kind_seq_idx").on(
      table.userId,
      table.caseId,
      table.kind,
      table.seq
    ),
    index("case_source_temp_expires_at_idx").on(table.expiresAt),
    check("case_source_temp_kind_check", sql`${table.kind} in ('ghi_chu', 'phieu_xn', 'loi_thoai')`),
    check(
      "case_source_temp_seq_check",
      sql`${table.seq} between 0 and 4 and (${table.kind} <> 'loi_thoai' or ${table.seq} = 0)`
    ),
  ]
);
