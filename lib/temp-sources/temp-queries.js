// Tầng truy vấn PostgreSQL cho bảng case_source_temp.
// Mọi câu lệnh (trừ purgeExpired) đều khóa theo (userId, caseId); mọi mốc thời gian đều do Node đặt bằng new Date().

import { randomUUID } from "node:crypto";
import { and, asc, eq, gt, gte, lte } from "drizzle-orm";
import { db } from "../db/index.js";
import { caseSourceTemp } from "../db/schema.js";
import { resolveTempSourceTtlMs } from "./constants.js";
import { buildTempSourceAad, decryptBytes, encryptBytes } from "./crypto.js";

// Mã hóa và lưu (hoặc ghi đè) một nguồn tạm, đồng thời xóa các vị trí seq thừa khi số tệp mới ít hơn lần trước
export async function upsertSource({ userId, caseId, kind, seq, fileCount, mime, bytes }) {
  const aad = buildTempSourceAad({ userId, caseId, kind, seq, mime });
  const encrypted = encryptBytes(bytes, { aad });
  const byteSize = bytes.byteLength;
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + resolveTempSourceTtlMs());

  await db.transaction(async (tx) => {
    await tx
      .insert(caseSourceTemp)
      .values({
        id: `cst_${randomUUID()}`,
        userId,
        caseId,
        kind,
        seq,
        mime,
        byteSize,
        data: encrypted,
        createdAt,
        expiresAt,
      })
      .onConflictDoUpdate({
        target: [
          caseSourceTemp.userId,
          caseSourceTemp.caseId,
          caseSourceTemp.kind,
          caseSourceTemp.seq,
        ],
        set: { mime, byteSize, data: encrypted, createdAt, expiresAt },
      });

    // Dọn các dòng thừa cùng loại (seq >= fileCount) để ảnh cũ không sót lại khi người dùng tải ít tệp hơn
    await tx
      .delete(caseSourceTemp)
      .where(
        and(
          eq(caseSourceTemp.userId, userId),
          eq(caseSourceTemp.caseId, caseId),
          eq(caseSourceTemp.kind, kind),
          gte(caseSourceTemp.seq, fileCount)
        )
      );
  });

  return { expiresAt };
}

// Liệt kê metadata các nguồn còn hạn của một ca (không đọc cột data, không giải mã)
export async function listSources({ userId, caseId }) {
  const now = new Date();
  return db
    .select({
      kind: caseSourceTemp.kind,
      seq: caseSourceTemp.seq,
      mime: caseSourceTemp.mime,
      byteSize: caseSourceTemp.byteSize,
      expiresAt: caseSourceTemp.expiresAt,
    })
    .from(caseSourceTemp)
    .where(
      and(
        eq(caseSourceTemp.userId, userId),
        eq(caseSourceTemp.caseId, caseId),
        gt(caseSourceTemp.expiresAt, now)
      )
    )
    .orderBy(asc(caseSourceTemp.kind), asc(caseSourceTemp.seq));
}

// Đọc và giải mã các nguồn còn hạn theo loại cho một ca (chỉ dùng ở server)
export async function readSources({ userId, caseId, kind }) {
  const now = new Date();
  const rows = await db
    .select({
      kind: caseSourceTemp.kind,
      seq: caseSourceTemp.seq,
      mime: caseSourceTemp.mime,
      byteSize: caseSourceTemp.byteSize,
      expiresAt: caseSourceTemp.expiresAt,
      data: caseSourceTemp.data,
    })
    .from(caseSourceTemp)
    .where(
      and(
        eq(caseSourceTemp.userId, userId),
        eq(caseSourceTemp.caseId, caseId),
        eq(caseSourceTemp.kind, kind),
        gt(caseSourceTemp.expiresAt, now)
      )
    )
    .orderBy(asc(caseSourceTemp.seq));

  return rows.map((row) => ({
    kind: row.kind,
    seq: row.seq,
    mime: row.mime,
    byteSize: row.byteSize,
    expiresAt: row.expiresAt,
    bytes: decryptBytes(row.data, {
      aad: buildTempSourceAad({
        userId,
        caseId,
        kind: row.kind,
        seq: row.seq,
        mime: row.mime,
      }),
    }),
  }));
}

// Xóa toàn bộ nguồn tạm của chính bác sĩ cho một ca; trả về số bản ghi đã xóa
export async function deleteSourcesForCase({ userId, caseId }) {
  const rows = await db
    .delete(caseSourceTemp)
    .where(and(eq(caseSourceTemp.userId, userId), eq(caseSourceTemp.caseId, caseId)))
    .returning({ id: caseSourceTemp.id });
  return rows.length;
}

// Xóa mọi bản ghi đã hết hạn trên toàn bảng (hàm duy nhất không khóa theo user và ca)
export async function purgeExpired() {
  const now = new Date();
  const rows = await db
    .delete(caseSourceTemp)
    .where(lte(caseSourceTemp.expiresAt, now))
    .returning({ id: caseSourceTemp.id });
  return rows.length;
}

export const tempSourceStore = {
  upsertSource,
  listSources,
  readSources,
  deleteSourcesForCase,
  purgeExpired,
};
