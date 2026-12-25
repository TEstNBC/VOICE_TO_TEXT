// Tạo OAuth client công khai phục vụ thử nghiệm cục bộ với MCP Inspector (chỉ chạy ngoài production).
// Chỉ in ra client_id, tuyệt đối không in secret hay thông tin nhạy cảm khác.

import { auth } from "../lib/auth.js";
import { pool } from "../lib/db/index.js";
import { MCP_SCOPES } from "../lib/oauth/config.js";

async function main() {
  if (process.env.NODE_ENV === "production") {
    console.error("Không được chạy oauth:dev-client trong môi trường production.");
    process.exitCode = 1;
    return;
  }

  if (!process.env.DATABASE_URL) {
    console.error("Thiếu biến môi trường DATABASE_URL trong .env.");
    process.exitCode = 1;
    return;
  }

  const created = await auth.api.adminCreateOAuthClient({
    body: {
      client_name: "MCP Inspector (dev)",
      redirect_uris: [
        "http://localhost:6274/oauth/callback",
        "http://localhost:6274/oauth/callback/debug",
      ],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      scope: MCP_SCOPES.join(" "),
    },
  });

  if (!created?.client_id) {
    console.error("Không nhận được client_id từ Better Auth.");
    process.exitCode = 1;
    return;
  }

  console.log(created.client_id);
}

main()
  .catch(() => {
    console.error("Tạo OAuth client dev thất bại. Kiểm tra kết nối PostgreSQL và schema OAuth.");
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
