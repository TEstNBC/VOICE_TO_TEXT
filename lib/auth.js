import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { jwt } from "better-auth/plugins/jwt";
import { mcp } from "@better-auth/mcp";
import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import { db } from "./db/index.js";
import * as schema from "./db/schema.js";
import * as oauthSchema from "./db/schema-oauth.js";
import * as oauthTokenSchema from "./db/schema-oauth-token.js";
import {
  ACCESS_TOKEN_SECONDS,
  MCP_SCOPES,
  REFRESH_TOKEN_SECONDS,
  getMcpResource,
  isAllowedCimdUrl,
} from "./oauth/config.js";
import { connectorConsentGuard } from "./oauth/consent-guard.js";

// Xác định địa chỉ gốc cho Better Auth và tài nguyên MCP; production bắt buộc có BETTER_AUTH_URL
function resolveAuthBaseUrl() {
  const configured = process.env.BETTER_AUTH_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
  if (process.env.NODE_ENV === "production" && !isBuildPhase) {
    throw new Error(
      "Thiếu biến môi trường BETTER_AUTH_URL trong môi trường production. Hãy đặt địa chỉ HTTPS công khai của website."
    );
  }
  return "http://localhost:3000";
}

const authBaseUrl = resolveAuthBaseUrl();
const authSchema = { ...schema, ...oauthSchema, ...oauthTokenSchema };

// Cấu hình Better Auth dùng PostgreSQL qua Drizzle ORM, kiêm máy chủ OAuth 2.1 cho connector Claude
export const auth = betterAuth({
  baseURL: authBaseUrl,
  disabledPaths: ["/token"],
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: authSchema,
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
  hooks: {
    // Chặn tài khoản không phải bác sĩ tự cấp quyền connector ngay ở tầng server
    before: connectorConsentGuard,
  },
  plugins: [
    jwt({ disableSettingJwtHeader: true }),
    mcp({
      loginPage: "/login",
      consentPage: "/oauth/dong-y",
      resource: getMcpResource(authBaseUrl),
      scopes: MCP_SCOPES,
      // Tắt cửa sổ tái sử dụng refresh token (mặc định thư viện là 30s) để chống replay
      refreshTokenReuseInterval: 0,
      // Cấm phiên người dùng tự tạo/sửa client OAuth qua API
      clientPrivileges: () => false,
      grantTypes: ["authorization_code", "refresh_token"],
      accessTokenExpiresIn: ACCESS_TOKEN_SECONDS,
      refreshTokenExpiresIn: REFRESH_TOKEN_SECONDS,
    }),
    cimd({
      fetchClientMetadataResource,
      metadataProfile: "mcp-2026-07-28",
      // Chỉ nhận Client ID Metadata Document phát hành từ https://claude.ai
      isMetadataDocumentUrlAllowed: (clientIdUrl) => isAllowedCimdUrl(clientIdUrl),
      // Địa chỉ nhận mã cấp quyền phải cùng origin với client_id (claude.ai), không trỏ ra máy lạ
      originBoundFields: ["redirect_uris", "post_logout_redirect_uris"],
    }),
  ],
});
