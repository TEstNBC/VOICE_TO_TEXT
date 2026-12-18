// Tầng truy vấn PostgreSQL cho bảng handwriting_note. Mọi câu lệnh đều khóa theo (userId, caseId) của chính bác sĩ.
// Tuyệt đối không log nội dung văn bản.

import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { handwritingNote } from "../db/schema.js";

// Lưu hoặc ghi đè bản đã lưu của bác sĩ cho một ca; trả về mốc thời gian cập nhật
export async function upsertHandwritingNote({ userId, caseId, text, fileCount, provider }) {
  const now = new Date();
  await db
    .insert(handwritingNote)
    .values({ id: `hn_${randomUUID()}`, userId, caseId, text, fileCount, provider, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: [handwritingNote.userId, handwritingNote.caseId],
      set: { text, fileCount, provider, updatedAt: now },
    });
  return { updatedAt: now };
}

// Đọc bản đã lưu của chính bác sĩ cho một ca (không bao giờ đọc bản của bác sĩ khác)
export async function findHandwritingNote({ userId, caseId }) {
  const rows = await db
    .select({
      text: handwritingNote.text,
      fileCount: handwritingNote.fileCount,
      provider: handwritingNote.provider,
      updatedAt: handwritingNote.updatedAt,
    })
    .from(handwritingNote)
    .where(and(eq(handwritingNote.userId, userId), eq(handwritingNote.caseId, caseId)))
    .limit(1);
  return rows[0] ?? null;
}

// Xóa bản đã lưu của chính bác sĩ cho một ca; trả về số bản đã xóa
export async function removeHandwritingNote({ userId, caseId }) {
  const rows = await db
    .delete(handwritingNote)
    .where(and(eq(handwritingNote.userId, userId), eq(handwritingNote.caseId, caseId)))
    .returning({ id: handwritingNote.id });
  return rows.length;
}

export const handwritingNoteStore = { upsertHandwritingNote, findHandwritingNote, removeHandwritingNote };
