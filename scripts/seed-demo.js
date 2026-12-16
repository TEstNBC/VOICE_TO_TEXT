import { auth } from "../lib/auth.js";
import { db, pool } from "../lib/db/index.js";
import { account, user } from "../lib/db/schema.js";

// Danh sách 3 tài khoản demo cố định (mật khẩu lấy từ biến môi trường DEMO_PASSWORD)
const DEMO_USERS = [
  {
    id: "user_admin_demo",
    email: "admin@demo.local",
    name: "Quản trị Demo",
    role: "admin",
  },
  {
    id: "user_bacsi1_demo",
    email: "bacsi1@demo.local",
    name: "Bác sĩ Demo 1",
    role: "doctor",
  },
  {
    id: "user_bacsi2_demo",
    email: "bacsi2@demo.local",
    name: "Bác sĩ Demo 2",
    role: "doctor",
  },
];

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error(
      "Thiếu biến môi trường DATABASE_URL. Hãy cấu hình DATABASE_URL trong file .env trước khi chạy db:seed."
    );
    process.exitCode = 1;
    return;
  }

  const demoPassword = process.env.DEMO_PASSWORD;
  if (!demoPassword || demoPassword.length < 8) {
    console.error(
      "Thiếu biến môi trường DEMO_PASSWORD hoặc mật khẩu ngắn hơn 8 ký tự. Hãy đặt DEMO_PASSWORD trong file .env (tối thiểu 8 ký tự)."
    );
    process.exitCode = 1;
    return;
  }

  // Dùng bộ băm mật khẩu chuẩn của Better Auth để tương thích hoàn toàn khi đăng nhập
  const ctx = await auth.$context;
  const now = new Date();

  for (const item of DEMO_USERS) {
    const hashedPassword = await ctx.password.hash(demoPassword);

    await db
      .insert(user)
      .values({
        id: item.id,
        name: item.name,
        email: item.email,
        emailVerified: true,
        role: item.role,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: user.id,
        set: {
          name: item.name,
          email: item.email,
          emailVerified: true,
          role: item.role,
          updatedAt: now,
        },
      });

    await db
      .insert(account)
      .values({
        id: `acc_${item.id}`,
        accountId: item.id,
        providerId: "credential",
        userId: item.id,
        password: hashedPassword,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: account.id,
        set: {
          accountId: item.id,
          providerId: "credential",
          userId: item.id,
          password: hashedPassword,
          updatedAt: now,
        },
      });
  }

  console.log("Đã tạo/cập nhật 3 tài khoản demo:");
  for (const item of DEMO_USERS) {
    console.log(`- ${item.email} (${item.role})`);
  }
}

main()
  .catch((error) => {
    console.error(
      "Lỗi khi chạy seed tài khoản demo:",
      error instanceof Error ? error.message : String(error)
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    // Đóng kết nối PostgreSQL để tiến trình Node thoát sạch
    await pool.end();
  });
