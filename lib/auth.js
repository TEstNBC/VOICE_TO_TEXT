import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "./db/index.js";
import * as schema from "./db/schema.js";

// Cấu hình Better Auth dùng PostgreSQL qua Drizzle ORM
export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    // Tắt đăng ký công khai để ngăn tự tạo tài khoản ngoài kiểm soát
    disableSignUp: true,
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: true,
        defaultValue: "doctor",
        // Cấm người dùng tự gán hoặc tự thay đổi vai trò qua request
        input: false,
      },
    },
  },
});
