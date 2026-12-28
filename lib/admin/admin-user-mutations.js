// Thao tác tạo tài khoản nội bộ mới trong PostgreSQL cho khu quản trị (/admin).
// Mật khẩu được băm qua Better Auth và tuyệt đối không trả mật khẩu hay token ra ngoài.

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { account, user } from "../db/schema.js";
import { auth } from "../auth.js";

// Kiểm tra lỗi trùng khóa duy nhất PostgreSQL (mã 23505)
function isUniqueViolation(error) {
  return error?.code === "23505" || error?.cause?.code === "23505";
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
