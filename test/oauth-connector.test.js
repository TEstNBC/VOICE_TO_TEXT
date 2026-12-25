import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ACCESS_TOKEN_SECONDS,
  CIMD_ALLOWED_ORIGINS,
  MCP_SCOPES,
  REFRESH_TOKEN_SECONDS,
  SCOPE_LABELS,
  getMcpResource,
  isAllowedCimdUrl,
} from "../lib/oauth/config.js";
import { decideConnectorConsent } from "../lib/oauth/consent-policy.js";
import { createConnectorConsentGuard } from "../lib/oauth/consent-guard.js";
import { persistAuditEvent } from "../lib/admin/audit-persist.js";
import { mergeAdminAccessLogs } from "../lib/admin/audit-merge.js";

function readRepoFile(relPath) {
  return readFileSync(new URL(`../${relPath}`, import.meta.url), "utf8");
}

describe("T70 Phần A — Cấu hình OAuth & chính sách cấp quyền connector", () => {
  test("config xuất đủ hằng số, nhãn tiếng Việt và kiểm tra origin CIMD đúng", () => {
    assert.deepEqual(MCP_SCOPES, ["hsba:doc", "hsba:ghi-nhap", "offline_access"]);
    for (const scope of MCP_SCOPES) {
      assert.equal(typeof SCOPE_LABELS[scope], "string");
      assert.ok(SCOPE_LABELS[scope].trim().length > 0, `Thiếu nhãn tiếng Việt cho ${scope}`);
    }
    assert.deepEqual(CIMD_ALLOWED_ORIGINS, ["https://claude.ai"]);
    assert.equal(ACCESS_TOKEN_SECONDS, 900);
    assert.equal(REFRESH_TOKEN_SECONDS, 2592000);
    assert.equal(getMcpResource("https://troly.example.vn/"), "https://troly.example.vn/api/mcp");
    assert.equal(getMcpResource("http://localhost:3000"), "http://localhost:3000/api/mcp");

    assert.equal(isAllowedCimdUrl("https://claude.ai/oauth/client.json"), true);
    assert.equal(isAllowedCimdUrl("http://claude.ai/oauth/client.json"), false);
    assert.equal(isAllowedCimdUrl("https://evil.example.com/client.json"), false);
    assert.equal(isAllowedCimdUrl("https://claude.ai.evil.com/client.json"), false);
    assert.equal(isAllowedCimdUrl("not-a-url"), false);
    assert.equal(isAllowedCimdUrl(null), false);
  });

  test("decideConnectorConsent chỉ cho phép vai doctor có id hợp lệ, mặc định chặn mọi trường hợp khác", () => {
    assert.deepEqual(decideConnectorConsent({ id: "u_doc", role: "doctor" }), { allow: true, reason: "doctor" });
    assert.deepEqual(decideConnectorConsent({ id: "u_adm", role: "admin" }), { allow: false, reason: "not_doctor" });
    assert.deepEqual(decideConnectorConsent({ id: "u_empty", role: "" }), { allow: false, reason: "not_doctor" });
    assert.deepEqual(decideConnectorConsent({ id: "u_other", role: "nurse" }), { allow: false, reason: "not_doctor" });
    assert.deepEqual(decideConnectorConsent(null), { allow: false, reason: "no_session" });
    assert.deepEqual(decideConnectorConsent(undefined), { allow: false, reason: "no_session" });
    assert.deepEqual(decideConnectorConsent({ role: "doctor" }), { allow: false, reason: "no_session" });
    assert.deepEqual(decideConnectorConsent({ id: "   ", role: "doctor" }), { allow: false, reason: "no_session" });
  });

  test("consent-guard chỉ áp dụng cho /oauth2/consent, chặn admin/chưa đăng nhập và ghi nhật ký mcp sạch", async () => {
    const auditCalls = [];
    const guard = createConnectorConsentGuard({
      readSession: async (ctx) => ctx._mockSession,
      writeAudit: async (entry) => {
        auditCalls.push(entry);
      },
    });

    const otherPathRes = await guard({
      path: "/sign-in/email",
      body: { accept: true },
      _mockSession: { user: { id: "u_adm", email: "admin@demo.local", role: "admin" } },
    });
    assert.equal(otherPathRes, undefined);
    assert.equal(auditCalls.length, 0);

    const doctorRes = await guard({
      path: "/oauth2/consent",
      body: { accept: true, scope: "hsba:doc", oauth_query: "sig=secret" },
      _mockSession: { user: { id: "u_doc", email: "bacsi1@demo.local", role: "doctor" } },
    });
    assert.equal(doctorRes, undefined);
    assert.equal(auditCalls.length, 0);

    const adminRes = await guard({
      path: "/oauth2/consent",
      body: { accept: true, scope: "hsba:doc", oauth_query: "sig=secret", client_id: "cid_1" },
      _mockSession: { user: { id: "u_adm", email: "admin@demo.local", role: "admin" } },
    });
    assert.equal(adminRes?.context?.body?.accept, false);
    assert.equal(auditCalls.length, 1);
    assert.equal(auditCalls[0].category, "mcp");
    assert.equal(auditCalls[0].tone, "alert");
    assert.equal(auditCalls[0].action, "Chặn cấp quyền connector");
    assert.equal(auditCalls[0].actorEmail, "admin@demo.local");
    assert.equal(auditCalls[0].actorRole, "admin");
    const serialized = JSON.stringify(auditCalls[0]);
    assert.equal(serialized.includes("hsba:doc"), false);
    assert.equal(serialized.includes("sig=secret"), false);
    assert.equal(serialized.includes("cid_1"), false);
  });
});

describe("T70 Phần A — Nhật ký category mcp, kiểm tĩnh lib/auth.js và thu hồi OAuth", () => {
  test("persistAuditEvent và mergeAdminAccessLogs giữ nguyên category mcp", async () => {
    const inserted = [];
    const fakeDb = {
      insert: () => ({
        values: (row) => {
          inserted.push(row);
          return { onConflictDoNothing: async () => {} };
        },
      }),
      delete: () => ({ where: async () => {} }),
    };

    await persistAuditEvent(
      {
        id: "mcp_test_1",
        category: "mcp",
        tone: "alert",
        action: "Chặn cấp quyền connector",
        actorEmail: "admin@demo.local",
        actorRole: "admin",
      },
      { dbClient: fakeDb }
    );
    assert.equal(inserted.length, 1);
    assert.equal(inserted[0].category, "mcp");

    const merged = mergeAdminAccessLogs({ dbAuditEvents: [inserted[0]] });
    assert.equal(merged.length, 1);
    assert.equal(merged[0].category, "mcp");
  });

  test("kiểm tĩnh lib/auth.js, admin-queries.js, route well-known và giới hạn < 200 dòng", () => {
    const authSrc = readRepoFile("lib/auth.js");
    assert.equal(authSrc.includes("mcp("), true);
    assert.equal(authSrc.includes("cimd("), true);
    assert.equal(authSrc.includes("jwt("), true);
    assert.equal(authSrc.includes("refreshTokenReuseInterval: 0"), true);
    assert.equal(authSrc.includes("clientPrivileges"), true);
    assert.equal(authSrc.includes('"/token"'), true);
    assert.equal(authSrc.includes("allowDynamicClientRegistration: true"), false);
    assert.equal(authSrc.includes("oauthProvider("), false);

    const queriesSrc = readRepoFile("lib/admin/admin-queries.js");
    assert.equal(queriesSrc.includes("oauthRefreshToken"), true);
    assert.equal(queriesSrc.includes("oauthAccessToken"), true);
    assert.equal(queriesSrc.includes("oauthConsent"), true);
    assert.equal(queriesSrc.includes("deleteUserOAuthRecords"), true);

    const wellKnownSrc = readRepoFile("app/.well-known/[...path]/route.js");
    assert.equal(wellKnownSrc.includes("export async function GET"), true);
    assert.equal(wellKnownSrc.includes("export async function HEAD"), true);
    assert.equal(wellKnownSrc.includes("auth.handler(request)"), true);

    const partAFiles = [
      "lib/auth.js",
      "lib/oauth/config.js",
      "lib/oauth/consent-policy.js",
      "lib/oauth/consent-guard.js",
      "lib/db/schema-oauth.js",
      "lib/db/schema-oauth-token.js",
      "drizzle.config.js",
      "app/.well-known/[...path]/route.js",
      "lib/admin/audit-persist.js",
      "lib/admin/audit-merge.js",
      "lib/admin/admin-queries.js",
      "scripts/tao-client-oauth-dev.mjs",
      "test/oauth-connector.test.js",
    ];
    for (const rel of partAFiles) {
      const content = readRepoFile(rel);
      const lineCount = content.split(/\r?\n/).length;
      assert.ok(lineCount < 200, `${rel} vượt quá 200 dòng (${lineCount})`);
      if (
        (rel.startsWith("app/") || rel.startsWith("lib/")) &&
        rel !== "lib/admin/audit-persist.js"
      ) {
        assert.equal(/\bconsole\./.test(content), false, `${rel} không được dùng console.*`);
      }
    }
  });
});
