// Tầng truy vấn PostgreSQL bằng Drizzle ORM cho khu quản trị (/admin).
// Mọi câu select đều liệt kê cột tường minh, tuyệt đối không đọc password hay token của tài khoản/phiên.

import { randomUUID } from "node:crypto";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { account, session, user } from "../db/schema.js";
import { oauthAccessToken, oauthConsent, oauthRefreshToken } from "../db/schema-oauth-token.js";
import { auth } from "../auth.js";

// Xóa toàn bộ token và đồng ý OAuth của tài khoản (refresh token vẫn sống khi xóa session)
async function deleteUserOAuthRecords(tx, targetUserId) {
  await tx.delete(oauthAccessToken).where(eq(oauthAccessToken.userId, targetUserId));
  await tx.delete(oauthRefreshToken).where(eq(oauthRefreshToken.userId, targetUserId));
  await tx.delete(oauthConsent).where(eq(oauthConsent.userId, targetUserId));
}

// Kiểm tra lỗi trùng khóa duy nhất PostgreSQL (mã 23505)
function isUniqueViolation(error) {
  return error?.code === "23505" || error?.cause?.code === "23505";
}

// Truy vấn danh sách tài khoản và 30 phiên đăng nhập mới nhất (chỉ lấy các cột siêu dữ liệu an toàn)
export async function queryAdminUsersAndSessions() {
  const users = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      emailVerified: user.emailVerified,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    })
    .from(user)
    .orderBy(asc(user.createdAt));

  // Tuyệt đối không select session.token
  const sessions = await db
    .select({
      id: session.id,
      userId: session.userId,
      expiresAt: session.expiresAt,
      createdAt: session.createdAt,
      ipAddress: session.ipAddress,
      userAgent: session.userAgent,
    })
    .from(session)
    .orderBy(desc(session.createdAt))
    .limit(30);

  return { users, sessions };
}

// Tạo tài khoản nội bộ mới trong transaction (băm mật khẩu qua Better Auth, không trả mật khẩu ra ngoài)
export async function insertManagedUser({ name, email, password, role }) {
  const existing = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, email))
    .limit(1);

  if (existing.length > 0) {
    return {
      ok: false,
      status: 409,
      error: "Email này đã tồn tại trong hệ thống.",
    };
  }

  // Dùng bộ băm mật khẩu chuẩn của Better Auth giống scripts/seed-demo.js để đăng nhập tương thích 100%
  const ctx = await auth.$context;
  const hashedPassword = await ctx.password.hash(password);
  const userId = `user_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const now = new Date();

  try {
    const createdUser = await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(user)
        .values({
          id: userId,
          name,
          email,
          emailVerified: true,
          role,
          createdAt: now,
          updatedAt: now,
        })
        .returning({
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          emailVerified: user.emailVerified,
          createdAt: user.createdAt,
        });

      await tx.insert(account).values({
        id: `acc_${userId}`,
        accountId: userId,
        providerId: "credential",
        userId,
        password: hashedPassword,
        createdAt: now,
        updatedAt: now,
      });

      return inserted[0];
    });

    return { ok: true, user: createdUser };
  } catch (error) {
    if (isUniqueViolation(error)) {
      return {
        ok: false,
        status: 409,
        error: "Email này đã tồn tại trong hệ thống.",
      };
    }
    throw error;
  }
}

// Cập nhật vai trò ("doctor" hoặc "admin") cho một tài khoản theo mã tài khoản.
// Cùng một transaction thu hồi toàn bộ phiên của tài khoản đó, buộc đăng nhập lại với vai trò mới
// (phòng thủ thêm, kể cả khi sau này có bật cookieCache của Better Auth).
export async function updateManagedUserRole({ targetUserId, role }) {
  return db.transaction(async (tx) => {
    const updated = await tx
      .update(user)
      .set({ role, updatedAt: new Date() })
      .where(eq(user.id, targetUserId))
      .returning({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        emailVerified: user.emailVerified,
        createdAt: user.createdAt,
      });

    if (updated.length === 0) {
      return {
        ok: false,
        status: 404,
        error: "Không tìm thấy tài khoản cần cập nhật.",
      };
    }

    const revoked = await tx
      .delete(session)
      .where(eq(session.userId, targetUserId))
      .returning({ id: session.id });
    await deleteUserOAuthRecords(tx, targetUserId);

    return { ok: true, user: updated[0], revokedCount: revoked.length };
  });
}

// Thu hồi toàn bộ phiên đăng nhập và token/đồng ý OAuth đang có của một tài khoản
export async function revokeManagedUserSessions({ targetUserId }) {
  return db.transaction(async (tx) => {
    const found = await tx
      .select({ id: user.id, email: user.email })
      .from(user)
      .where(eq(user.id, targetUserId))
      .limit(1);

    if (found.length === 0) {
      return {
        ok: false,
        status: 404,
        error: "Không tìm thấy tài khoản cần thu hồi phiên.",
      };
    }

    const deleted = await tx
      .delete(session)
      .where(eq(session.userId, targetUserId))
      .returning({ id: session.id });
    await deleteUserOAuthRecords(tx, targetUserId);

    return {
      ok: true,
      targetEmail: found[0].email,
      revokedCount: deleted.length,
    };
  });
}
