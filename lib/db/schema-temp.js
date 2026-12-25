import { sql } from "drizzle-orm";
import {
  check,
  customType,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { user } from "./schema-auth.js";

// Kiểu cột nhị phân bytea của PostgreSQL dùng để lưu nội dung đã mã hóa cho kho tạm
export const bytea = customType({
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

// Bản nháp HSBA do Claude lập, lưu tạm mã hóa AES-256-GCM tối đa 72 giờ; mỗi bác sĩ chỉ giữ 1 bản mới nhất cho mỗi ca, giờ do Node đặt
export const hsbaDraft = pgTable(
  "hsba_draft",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    caseId: text("case_id").notNull(),
    draft: bytea("draft").notNull(),
    status: text("status").notNull(),
    createdAt: timestamp("created_at").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
  },
  (table) => [
    uniqueIndex("hsba_draft_user_case_idx").on(table.userId, table.caseId),
    index("hsba_draft_expires_at_idx").on(table.expiresAt),
    // Chỉ nhận hai trạng thái: cho_duyet và da_nhan (bấm Bỏ sẽ xóa hẳn dòng)
    check("hsba_draft_status_check", sql`${table.status} in ('cho_duyet', 'da_nhan')`),
  ]
);
