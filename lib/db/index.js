import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema.js";

const { Pool } = pg;
const globalForDb = globalThis;

// Giữ một Pool dùng chung trên globalThis khi chạy dev để tránh tạo quá nhiều kết nối lúc hot-reload
export const pool =
  globalForDb.__troLyBacSiPgPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__troLyBacSiPgPool = pool;
}

export const db = drizzle(pool, { schema });
