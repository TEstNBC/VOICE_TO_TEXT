// Script dọn các bản nguồn tạm đã quá hạn trong bảng case_source_temp (chạy qua cron mỗi giờ hoặc thủ công).
// Không in thông điệp lỗi gốc để tránh lộ câu SQL ra nhật ký hệ thống.

import { pool } from "../lib/db/index.js";
import { purgeExpired } from "../lib/temp-sources/temp-queries.js";

const ERR_MESSAGE = "Không thể dọn nguồn tạm quá hạn lúc này.";

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error(ERR_MESSAGE);
    process.exitCode = 1;
    return;
  }

  const deletedCount = await purgeExpired();
  console.log(`Đã xoá ${deletedCount} bản nguồn tạm quá hạn.`);
}

main()
  .catch(() => {
    console.error(ERR_MESSAGE);
    process.exitCode = 1;
  })
  .finally(async () => {
    // Đóng kết nối PostgreSQL để tiến trình Node thoát sạch
    await pool.end().catch(() => {});
  });
