// T70: test cho các lỗi reviewer nêu (25/12/2026): nhật ký giả khi chưa đăng nhập, CIMD redirect_uris cùng origin,
// liên kết OAuth hết hạn, http localhost chỉ trên máy thử, script dev từ chối khi BETTER_AUTH_URL không phải localhost.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createConnectorConsentGuard } from "../lib/oauth/consent-guard.js";
import { isExpiredOAuthLink, isSafePostLoginUrl, pageAllowsLocalHttp } from "../lib/oauth/login-redirect.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

describe("T70 sửa sau soát", () => {
  test("chưa đăng nhập gọi /oauth2/consent: không ghi nhật ký, không đổi body", async () => {
    const audits = [];
    const guard = createConnectorConsentGuard({
      readSession: async () => null,
      writeAudit: async (e) => audits.push(e),
    });
    for (let i = 0; i < 3; i++) {
      const res = await guard({ path: "/oauth2/consent", body: { accept: true, oauth_query: "rac" } });
      assert.equal(res, undefined);
    }
    assert.equal(audits.length, 0);
  });

  test("có phiên nhưng không phải bác sĩ: vẫn ghi đúng 1 dòng và ép accept:false", async () => {
    const audits = [];
    const guard = createConnectorConsentGuard({
      readSession: async () => ({ user: { id: "u1", email: "admin@demo.local", role: "admin" } }),
      writeAudit: async (e) => audits.push(e),
    });
    const res = await guard({ path: "/oauth2/consent", body: { accept: true } });
    assert.equal(res.context.body.accept, false);
    assert.equal(audits.length, 1);
  });

  test("cimd bắt redirect_uris cùng origin với client_id", () => {
    const src = read("lib/auth.js").replace(/\/\/.*$/gm, "");
    assert.match(src, /originBoundFields:\s*\[\s*"redirect_uris"\s*,\s*"post_logout_redirect_uris"\s*\]/);
  });

  test("liên kết OAuth hết hạn được nhận ra, trang login báo đúng", () => {
    assert.equal(isExpiredOAuthLink(400, { error: "invalid_signature" }), true);
    assert.equal(isExpiredOAuthLink(401, { error: "invalid_signature" }), false);
    assert.equal(isExpiredOAuthLink(400, { code: "INVALID_EMAIL_OR_PASSWORD" }), false);
    assert.equal(isExpiredOAuthLink(400, null), false);
    const login = read("app/login/page.js");
    assert.match(login, /isExpiredOAuthLink\(/);
    assert.match(login, /Liên kết đã hết hạn, hãy bấm Connect lại trong Claude/);
  });

  test("http://localhost chỉ được khi chính trang đang chạy trên localhost", () => {
    assert.equal(isSafePostLoginUrl("http://localhost:6274/oauth/callback"), false);
    assert.equal(isSafePostLoginUrl("http://localhost:6274/oauth/callback", { allowLocalHttp: false }), false);
    assert.equal(isSafePostLoginUrl("http://localhost:6274/oauth/callback", { allowLocalHttp: true }), true);
    assert.equal(isSafePostLoginUrl("http://evil.com/cb", { allowLocalHttp: true }), false);
    assert.equal(isSafePostLoginUrl("https://claude.ai/api/mcp/auth_callback"), true);
    assert.equal(pageAllowsLocalHttp("localhost"), true);
    assert.equal(pageAllowsLocalHttp("127.0.0.1"), true);
    assert.equal(pageAllowsLocalHttp("bacsi.example.vn"), false);
  });

  test("script dev từ chối khi BETTER_AUTH_URL không phải localhost (không chạm DB)", () => {
    const scriptPath = fileURLToPath(new URL("../scripts/tao-client-oauth-dev.mjs", import.meta.url));
    const env = { ...process.env, BETTER_AUTH_URL: "https://bacsi.example.vn" };
    delete env.NODE_ENV;
    delete env.DATABASE_URL;
    const r = spawnSync(process.execPath, [scriptPath], { env, encoding: "utf8", timeout: 20000 });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /localhost/);
    assert.equal(r.stdout.trim(), "");
  });
});
