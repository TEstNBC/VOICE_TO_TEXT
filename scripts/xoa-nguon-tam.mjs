// Script dọn các bản ghi quá hạn trong hai bảng kho tạm case_source_temp và hsba_draft (chạy qua cron mỗi giờ hoặc thủ công).
// Dùng Promise.allSettled và in riêng từng bảng; không in "Đã xoá 0" cho bảng lỗi và không lộ thông điệp SQL gốc.

import path from "node:path";
import { fileURLToPath } from "node:url";

const ERR_NO_DB = "Không thể dọn nguồn tạm quá hạn lúc này.";
const TABLES = [
  { name: "case_source_temp", label: "bản nguồn tạm" },
  { name: "hsba_draft", label: "bản nháp Claude" },
];

// Thực thi dọn hai bảng độc lập và trả về mã thoát (0 khi cả hai thành công, 1 khi thiếu DB hoặc có bảng lỗi)
export async function runTempPurge({
  databaseUrl,
  purgeSources,
  purgeDrafts,
  log = console.log,
  error = console.error,
} = {}) {
  if (!databaseUrl) {
    error(ERR_NO_DB);
    return 1;
  }

  const results = await Promise.allSettled([purgeSources(), purgeDrafts()]);
  let exitCode = 0;

  for (let i = 0; i < TABLES.length; i += 1) {
    const { name, label } = TABLES[i];
    const res = results[i];
    if (res.status === "fulfilled") {
      log(`Đã xoá ${res.value} ${label} quá hạn (${name}).`);
    } else {
      error(`Không xoá được ${name}.`);
      exitCode = 1;
    }
  }

  return exitCode;
}

// Tách riêng để test: nhận hàm nạp module (mặc định import thật) và luôn đóng pool nếu đã mở
export async function main({
  env = process.env,
  loadModules = () =>
    Promise.all([
      import("../lib/db/index.js"),
      import("../lib/temp-sources/temp-queries.js"),
      import("../lib/claude-draft/draft-queries.js"),
    ]),
  error = console.error,
} = {}) {
  if (!env.DATABASE_URL) {
    error(ERR_NO_DB);
    return 1;
  }

  let pool = null;
  try {
    const [db, { purgeExpired }, { purgeExpiredDrafts }] = await loadModules();
    pool = db.pool;
    return await runTempPurge({
      databaseUrl: env.DATABASE_URL,
      purgeSources: purgeExpired,
      purgeDrafts: purgeExpiredDrafts,
      error,
    });
  } catch {
    // In lỗi gọn, không lộ thông điệp SQL/stack gốc
    error(ERR_NO_DB);
    return 1;
  } finally {
    // Đóng kết nối PostgreSQL để tiến trình Node thoát sạch
    if (pool) await pool.end().catch(() => {});
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  main()
    .then((code) => {
      process.exitCode = code;
    })
    .catch(() => {
      console.error(ERR_NO_DB);
      process.exitCode = 1;
    });
}
