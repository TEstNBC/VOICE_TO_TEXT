import { defineConfig } from "drizzle-kit";

// Tải biến môi trường từ .env khi chạy drizzle-kit cục bộ (nếu chưa có sẵn)
if (!process.env.DATABASE_URL && typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile();
  } catch {
    // Bỏ qua nếu không có file .env (biến môi trường đã được thiết lập sẵn)
  }
}

export default defineConfig({
  schema: [
    "./lib/db/schema.js",
    "./lib/db/schema-oauth.js",
    "./lib/db/schema-oauth-token.js",
  ],
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
});
