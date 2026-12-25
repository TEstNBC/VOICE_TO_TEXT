// Script dọn các bản ghi quá hạn trong hai bảng kho tạm case_source_temp và hsba_draft (chạy qua cron mỗi giờ hoặc thủ công).
// Dùng Promise.allSettled để thiếu một bảng vẫn dọn được bảng kia; không in thông điệp lỗi gốc để tránh lộ câu SQL.

import { pool } from "../lib/db/index.js";
import { purgeExpired } from "../lib/temp-sources/temp-queries.js";
import { purgeExpiredDrafts } from "../lib/claude-draft/draft-queries.js";

const ERR_MESSAGE = "Không thể dọn nguồn tạm quá hạn lúc này.";

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error(ERR_MESSAGE);
    process.exitCode = 1;
    return;
  }

  const [sourcesRes, draftsRes] = await Promise.allSettled([
    purgeExpired(),
    purgeExpiredDrafts(),
  ]);
  const sourcesCount = sourcesRes.status === "fulfilled" ? sourcesRes.value : 0;
  const draftsCount = draftsRes.status === "fulfilled" ? draftsRes.value : 0;

  if (sourcesRes.status === "fulfilled" || draftsRes.status === "fulfilled") {
    console.log(`Đã xoá ${sourcesCount} bản nguồn tạm và ${draftsCount} bản nháp Claude quá hạn.`);
  }
  if (sourcesRes.status === "rejected" || draftsRes.status === "rejected") {
    console.error(ERR_MESSAGE);
    process.exitCode = 1;
  }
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
