// Tầng truy vấn PostgreSQL cho bảng hsba_draft (bản nháp HSBA do Claude lập, lưu tạm mã hóa 72 giờ).
// Mọi câu lệnh (trừ purgeExpiredDrafts) đều khóa theo (userId, caseId); mọi mốc thời gian do Node đặt bằng new Date().

import { randomUUID } from "node:crypto";
import { and, eq, gt, inArray, lte } from "drizzle-orm";
import { db } from "../db/index.js";
import { hsbaDraft } from "../db/schema.js";
import { resolveTempSourceTtlMs } from "../temp-sources/constants.js";
import { decryptBytes, encryptBytes } from "../temp-sources/crypto.js";

const ACTIVE_STATUSES = ["cho_duyet", "da_nhan"];

// Dựng chuỗi AAD riêng cho hsba_draft gắn chặt userId, caseId và id bản nháp
export function buildClaudeDraftAad({ userId, caseId, id }) {
  return JSON.stringify(["hsba_draft", userId, caseId, id]);
}

// Mã hóa và lưu (hoặc ghi đè) bản nháp Claude cho một ca: ghi đè luôn đổi id, đặt lại cho_duyet và hạn mới
export async function upsertDraft({ userId, caseId, payload }) {
  const id = `hd_${randomUUID()}`;
  const aad = buildClaudeDraftAad({ userId, caseId, id });
  const plain = Buffer.from(JSON.stringify(payload), "utf8");
  const encrypted = encryptBytes(plain, { aad });
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + resolveTempSourceTtlMs());

  await db
    .insert(hsbaDraft)
    .values({
      id,
      userId,
      caseId,
      draft: encrypted,
      status: "cho_duyet",
      createdAt,
      expiresAt,
    })
    .onConflictDoUpdate({
      target: [hsbaDraft.userId, hsbaDraft.caseId],
      set: {
        id,
        draft: encrypted,
        status: "cho_duyet",
        createdAt,
        expiresAt,
      },
    });

  return { id, expiresAt };
}

// Đọc và giải mã bản nháp còn hạn của đúng bác sĩ + ca; trả null nếu không có hoặc đã hết hạn
export async function readDraft({ userId, caseId }) {
  const now = new Date();
  const rows = await db
    .select({
      id: hsbaDraft.id,
      status: hsbaDraft.status,
      draft: hsbaDraft.draft,
      createdAt: hsbaDraft.createdAt,
      expiresAt: hsbaDraft.expiresAt,
    })
    .from(hsbaDraft)
    .where(
      and(
        eq(hsbaDraft.userId, userId),
        eq(hsbaDraft.caseId, caseId),
        gt(hsbaDraft.expiresAt, now)
      )
    )
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  const decrypted = decryptBytes(row.draft, {
    aad: buildClaudeDraftAad({ userId, caseId, id: row.id }),
  });
  const parsed = JSON.parse(decrypted.toString("utf8"));

  return {
    id: row.id,
    status: row.status,
    banNhap: typeof parsed?.banNhap === "string" ? parsed.banNhap : "",
    choChuaChac: Array.isArray(parsed?.choChuaChac) ? parsed.choChuaChac : [],
    canhBao: Array.isArray(parsed?.canhBao) ? parsed.canhBao : [],
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
  };
}

// Cập nhật trạng thái bản nháp: chỉ UPDATE khi đúng id, còn hạn và đang ở trạng thái hợp lệ; trả số dòng đổi
export async function updateStatus({ userId, caseId, id, status }) {
  const now = new Date();
  const rows = await db
    .update(hsbaDraft)
    .set({ status })
    .where(
      and(
        eq(hsbaDraft.userId, userId),
        eq(hsbaDraft.caseId, caseId),
        eq(hsbaDraft.id, id),
        gt(hsbaDraft.expiresAt, now),
        inArray(hsbaDraft.status, ACTIVE_STATUSES)
      )
    )
    .returning({ id: hsbaDraft.id });

  return rows.length;
}

// Xóa bản nháp của đúng bác sĩ + ca; nếu có id thì chỉ xóa đúng phiên bản đó; trả số dòng đã xóa
export async function deleteDraft({ userId, caseId, id }) {
  const conditions = [eq(hsbaDraft.userId, userId), eq(hsbaDraft.caseId, caseId)];
  if (typeof id === "string" && id.length > 0) {
    conditions.push(eq(hsbaDraft.id, id));
  }

  const rows = await db
    .delete(hsbaDraft)
    .where(and(...conditions))
    .returning({ id: hsbaDraft.id });

  return rows.length;
}

// Xóa mọi bản nháp đã hết hạn trên toàn bảng (hàm duy nhất không khóa theo user và ca)
export async function purgeExpiredDrafts() {
  const now = new Date();
  const rows = await db
    .delete(hsbaDraft)
    .where(lte(hsbaDraft.expiresAt, now))
    .returning({ id: hsbaDraft.id });

  return rows.length;
}

export const claudeDraftStore = {
  upsertDraft,
  readDraft,
  updateStatus,
  deleteDraft,
  purgeExpiredDrafts,
};
