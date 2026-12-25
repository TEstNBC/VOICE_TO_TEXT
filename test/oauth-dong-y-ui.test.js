import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server.js";
import { proxy, config as proxyConfig } from "../proxy.js";
import {
  extractOAuthQuery,
  isSafePostLoginUrl,
  resolvePostLoginUrl,
} from "../lib/oauth/login-redirect.js";

function readRepoFile(relPath) {
  return readFileSync(new URL(`../${relPath}`, import.meta.url), "utf8");
}

describe("T70 B1 — Proxy cho qua metadata OAuth & vẫn chặn /oauth/dong-y", () => {
  test("proxy cho qua /.well-known/oauth-protected-resource và /api/auth/oauth2/authorize khi không cookie", () => {
    const allowedPaths = [
      "/.well-known",
      "/.well-known/oauth-protected-resource",
      "/.well-known/oauth-protected-resource/api/mcp",
      "/.well-known/oauth-authorization-server/api/auth",
      "/api/auth/oauth2/authorize?client_id=dev",
    ];
    for (const path of allowedPaths) {
      const req = new NextRequest(`https://troly.example.vn${path}`);
      const res = proxy(req);
      assert.equal(res.headers.get("location"), null, `Proxy không được chặn ${path}`);
    }
  });

  test("proxy vẫn chặn /oauth/dong-y khi không cookie và cho qua khi có cookie phiên", () => {
    const noCookieReq = new NextRequest("https://troly.example.vn/oauth/dong-y?sig=abc");
    const blockedRes = proxy(noCookieReq);
    assert.equal(blockedRes.status, 307);
    assert.equal(blockedRes.headers.get("location"), "https://troly.example.vn/login");

    const withCookieReq = new NextRequest("https://troly.example.vn/oauth/dong-y?sig=abc", {
      headers: { cookie: "better-auth.session_token=demo-token" },
    });
    const allowedRes = proxy(withCookieReq);
    assert.equal(allowedRes.headers.get("location"), null);
  });

  test("matcher của proxy bỏ qua /.well-known và /api nhưng vẫn khớp /oauth/dong-y", () => {
    const matcherRegex = new RegExp(`^${proxyConfig.matcher[0]}$`);
    assert.equal(matcherRegex.test("/.well-known"), false);
    assert.equal(matcherRegex.test("/.well-known/oauth-protected-resource"), false);
    assert.equal(matcherRegex.test("/.well-known/oauth-protected-resource/api/mcp"), false);
    assert.equal(matcherRegex.test("/api/auth/oauth2/authorize"), false);
    assert.equal(matcherRegex.test("/oauth/dong-y"), true);
  });
});

describe("T70 B1 — Trang đăng nhập gửi oauth_query và kiểm tra URL chuyển hướng", () => {
  test("extractOAuthQuery chỉ lấy nguyên query khi có sig= hợp lệ", () => {
    assert.equal(
      extractOAuthQuery("?client_id=claude&sig=abc123&exp=999"),
      "client_id=claude&sig=abc123&exp=999"
    );
    assert.equal(extractOAuthQuery("?sig=onlysig"), "sig=onlysig");
    assert.equal(extractOAuthQuery("?client_id=claude"), "");
    assert.equal(extractOAuthQuery("?sig="), "");
    assert.equal(extractOAuthQuery(""), "");
    assert.equal(extractOAuthQuery(null), "");
  });

  test("chỉ chuyển trang theo URL tương đối an toàn hoặc https: khi đã gửi oauth_query", () => {
    assert.equal(isSafePostLoginUrl("/oauth/dong-y?sig=1"), true);
    assert.equal(isSafePostLoginUrl("https://claude.ai/api/mcp/auth_callback?code=1"), true);

    // Chặn mọi URL không an toàn
    assert.equal(isSafePostLoginUrl("//evil.example.com/phish"), false);
    assert.equal(isSafePostLoginUrl("/\\evil.example.com/phish"), false);
    assert.equal(isSafePostLoginUrl("http://evil.example.com/cb"), false);
    assert.equal(isSafePostLoginUrl("javascript:alert(1)"), false);
    assert.equal(isSafePostLoginUrl("data:text/html,hi"), false);
    assert.equal(isSafePostLoginUrl(""), false);
    assert.equal(isSafePostLoginUrl(null), false);

    // Chỉ tin URL máy chủ trả về khi chính form đã gửi oauth_query và redirect === true
    assert.equal(
      resolvePostLoginUrl({ redirect: true, url: "/oauth/dong-y?sig=1" }, true),
      "/oauth/dong-y?sig=1"
    );
    assert.equal(
      resolvePostLoginUrl({ redirect: true, url: "https://claude.ai/callback" }, true),
      "https://claude.ai/callback"
    );
    assert.equal(
      resolvePostLoginUrl({ redirect: true, url: "https://claude.ai/callback" }, false),
      "/"
    );
    assert.equal(
      resolvePostLoginUrl({ redirect: false, url: "/oauth/dong-y?sig=1" }, true),
      "/"
    );
    assert.equal(
      resolvePostLoginUrl({ redirect: true, url: "http://phong-kham-gia.example/oauth/dong-y" }, true),
      "/"
    );
    assert.equal(
      resolvePostLoginUrl({ redirect: true, url: "//evil.example.com" }, true),
      "/"
    );
    assert.equal(resolvePostLoginUrl(null, true), "/");
  });

  test("kiểm tĩnh app/login/page.js và các tệp B1 đạt giới hạn dòng, không console.*", () => {
    const loginSrc = readRepoFile("app/login/page.js");
    assert.equal(loginSrc.includes("oauth_query"), true);
    assert.equal(loginSrc.includes("extractOAuthQuery"), true);
    assert.equal(loginSrc.includes("resolvePostLoginUrl"), true);
    assert.equal(loginSrc.includes("window.location.replace(redirectUrl)"), true);

    for (const rel of [
      "proxy.js",
      "app/login/page.js",
      "lib/oauth/login-redirect.js",
      "test/oauth-dong-y-ui.test.js",
    ]) {
      const content = readRepoFile(rel);
      const lineCount = content.split(/\r?\n/).length;
      assert.ok(lineCount < 200, `${rel} vượt quá 200 dòng (${lineCount})`);
      if (rel.startsWith("app/") || rel.startsWith("lib/") || rel === "proxy.js") {
        assert.equal(/\bconsole\./.test(content), false, `${rel} không được dùng console.*`);
      }
    }
  });
});

test("Sau đăng nhập: http chỉ được với localhost, không nhận http ra ngoài", async () => {
  const { isSafePostLoginUrl } = await import("../lib/oauth/login-redirect.js");
  assert.equal(isSafePostLoginUrl("http://localhost:6274/oauth/callback?code=x", { allowLocalHttp: true }), true);
  assert.equal(isSafePostLoginUrl("http://127.0.0.1:6274/oauth/callback", { allowLocalHttp: true }), true);
  assert.equal(isSafePostLoginUrl("http://localhost.evil.com/x"), false);
  assert.equal(isSafePostLoginUrl("http://evil.com/x"), false);
  assert.equal(isSafePostLoginUrl("javascript:alert(1)"), false);
});

describe("T70 B2 — Trang đồng ý, form, bộ lọc admin, tài liệu", () => {
  const formSrc = readRepoFile("components/oauth/consent-form.js");
  const pageSrc = readRepoFile("app/oauth/dong-y/page.js");

  test("components/oauth không dùng console. và process.env", () => {
    assert.equal(/\bconsole\./.test(formSrc), false);
    assert.equal(formSrc.includes("process.env"), false);
    assert.equal(formSrc.startsWith('"use client"'), true);
  });

  test("form tự gửi accept:false đúng 1 lần (useRef) và chỉ chuyển theo URL an toàn", () => {
    assert.match(formSrc, /useRef\(false\)/);
    assert.match(formSrc, /autoDenySentRef\.current\s*=\s*true/);
    assert.match(formSrc, /submit\(false\)/);
    assert.match(formSrc, /"\/api\/auth\/oauth2\/consent"/);
    assert.match(formSrc, /oauth_query: oauthQuery/);
    assert.match(formSrc, /isSafePostLoginUrl\(url, \{ allowLocalHttp: pageAllowsLocalHttp\(/);
    assert.match(formSrc, /min-h-11/);
    assert.equal(formSrc.includes("Chỉ bác sĩ mới cấp quyền được."), true);
  });

  test("trang server kiểm chữ ký bằng verifyOAuthQueryParams và áp chính sách bác sĩ", () => {
    assert.match(pageSrc, /verifyOAuthQueryParams\(oauthQuery, secret\)/);
    assert.match(pageSrc, /decideConnectorConsent\(/);
    assert.match(pageSrc, /getOAuthClientPublic\(/);
    assert.equal(pageSrc.includes("Liên kết đã hết hạn, hãy bấm Connect lại trong Claude"), true);
    assert.equal(/\bconsole\./.test(pageSrc), false);
  });

  test("access-log-panel có bộ lọc Connector Claude, tệp mới < 200 dòng", () => {
    const panelSrc = readRepoFile("components/admin/access-log-panel.js");
    assert.match(panelSrc, /id: "mcp", label: "Connector Claude"/);
    for (const rel of [
      "app/oauth/dong-y/page.js",
      "components/oauth/consent-form.js",
      "components/admin/access-log-panel.js",
      "docs/02-ky-thuat/2026-12-25-connector-oauth.md",
    ]) {
      const lineCount = readRepoFile(rel).split(/\r?\n/).length;
      assert.ok(lineCount < 200, `${rel} vượt quá 200 dòng (${lineCount})`);
    }
    assert.equal(readRepoFile("docs/README.md").includes("2026-12-25-connector-oauth.md"), true);
  });
});
