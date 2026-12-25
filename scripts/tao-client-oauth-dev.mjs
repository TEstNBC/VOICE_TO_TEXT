// Tạo OAuth client công khai phục vụ thử nghiệm cục bộ với MCP Inspector (chỉ chạy ngoài production).
// Chỉ in ra client_id, tuyệt đối không in secret hay thông tin nhạy cảm khác.
// Ghi thẳng vào bảng oauth_client: lib/auth.js đặt clientPrivileges luôn từ chối, nên API tạo client
// (kể cả adminCreateOAuthClient) bị chặn có chủ đích; Claude thật đăng ký qua CIMD, không cần bảng này.

import { randomBytes, randomUUID } from "node:crypto";
import { db, pool } from "../lib/db/index.js";
import { oauthClient, oauthClientResource, oauthResource } from "../lib/db/schema-oauth.js";
import { MCP_SCOPES, getMcpResource } from "../lib/oauth/config.js";

// Địa chỉ nhận mã cấp quyền của MCP Inspector chạy trên máy
const INSPECTOR_REDIRECTS = [
  "http://localhost:6274/oauth/callback",
  "http://localhost:6274/oauth/callback/debug",
];

async function main() {
  if (process.env.NODE_ENV === "production") {
    console.error("Không được chạy oauth:dev-client trong môi trường production.");
    process.exitCode = 1;
    return;
  }

  // Lỡ chạy trên VPS (thường không đặt NODE_ENV) thì địa chỉ web không phải localhost: từ chối
  let baseHost = "localhost";
  try {
    baseHost = new URL(process.env.BETTER_AUTH_URL?.trim() || "http://localhost:3000").hostname;
  } catch {
    baseHost = "";
  }
  if (!["localhost", "127.0.0.1"].includes(baseHost)) {
    console.error("Chỉ chạy oauth:dev-client trên máy thử (BETTER_AUTH_URL phải là localhost).");
    process.exitCode = 1;
    return;
  }

  if (!process.env.DATABASE_URL) {
    console.error("Thiếu biến môi trường DATABASE_URL trong .env.");
    process.exitCode = 1;
    return;
  }

  const now = new Date();
  // Tài nguyên /api/mcp: thư viện bắt client phải được liên kết với tài nguyên (invalid_target nếu thiếu).
  // Client đăng ký qua thư viện (CIMD của Claude) được liên kết tự động; client ghi tay phải tự thêm dòng liên kết.
  const resourceId = getMcpResource(process.env.BETTER_AUTH_URL?.trim() || "http://localhost:3000");
  await db
    .insert(oauthResource)
    .values({ id: randomUUID(), identifier: resourceId, name: resourceId, createdAt: now, updatedAt: now })
    .onConflictDoNothing({ target: oauthResource.identifier });
  const clientId = `dev-inspector-${randomBytes(12).toString("hex")}`;
  // Client công khai: không có secret, bắt buộc PKCE, chỉ 2 kiểu cấp token
  await db.insert(oauthClient).values({
    id: randomUUID(),
    clientId,
    name: "MCP Inspector (dev)",
    disabled: false,
    skipConsent: false,
    scopes: MCP_SCOPES,
    redirectUris: INSPECTOR_REDIRECTS,
    tokenEndpointAuthMethod: "none",
    grantTypes: ["authorization_code", "refresh_token"],
    responseTypes: ["code"],
    requirePKCE: true,
    createdAt: now,
    updatedAt: now,
  });
  await db.insert(oauthClientResource).values({ id: randomUUID(), clientId, resourceId, createdAt: now });

  console.log(clientId);
}

main()
  .catch(() => {
    console.error("Tạo OAuth client dev thất bại. Kiểm tra kết nối PostgreSQL và schema OAuth.");
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end().catch(() => {});
  });
