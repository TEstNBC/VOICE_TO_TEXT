// Tầng truy vấn PostgreSQL bằng Drizzle ORM cho khu quản trị (/admin).
// Mọi câu select đều liệt kê cột tường minh, tuyệt đối không đọc password hay token của tài khoản/phiên.

import { asc, desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { session, user } from "../db/schema.js";
import { oauthAccessToken, oauthConsent, oauthRefreshToken } from "../db/schema-oauth-token.js";

// Re-export thao tác tạo tài khoản đã tách sang admin-user-mutations.js để nơi gọi không phải sửa import
export { insertManagedUser } from "./admin-user-mutations.js";

// Xóa toàn bộ token và đồng ý OAuth của tài khoản (refresh token vẫn sống khi xóa session)
async function deleteUserOAuthRecords(tx, targetUserId) {
  await tx.delete(oauthAccessToken).where(eq(oauthAccessToken.userId, targetUserId));
  await tx.delete(oauthRefreshToken).where(eq(oauthRefreshToken.userId, targetUserId));
  await tx.delete(oauthConsent).where(eq(oauthConsent.userId, targetUserId));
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
