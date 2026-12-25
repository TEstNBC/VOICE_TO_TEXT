// T70 — Test bổ sung sau tiêm lỗi: siết cấu hình OAuth trong lib/auth.js, thu hồi token khi admin
// thu hồi phiên/đổi vai, và script tạo client dev phải từ chối chạy ở production.
// Kiểm tĩnh mã nguồn (không import lib/auth.js vì khởi tạo Better Auth sẽ thử kết nối PostgreSQL).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

function readRepoFile(relPath) {
  return readFileSync(new URL(`../${relPath}`, import.meta.url), "utf8");
}

// Bỏ comment để kiểm tĩnh không bị đánh lừa bởi chữ trong chú thích
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

// Cắt thân một hàm export (từ khai báo tới khai báo export kế tiếp hoặc hết tệp)
function exportedFunctionBody(src, name) {
  const start = src.indexOf(`export async function ${name}(`);
  assert.ok(start >= 0, `Không thấy hàm ${name}`);
  const next = src.indexOf("\nexport ", start + 1);
  return src.slice(start, next < 0 ? undefined : next);
}

describe("T70 — lib/auth.js: cấu hình máy chủ OAuth không bị nới lỏng", () => {
  const authSrc = stripComments(readRepoFile("lib/auth.js"));

  test("clientPrivileges luôn trả false (phiên người dùng không tạo/sửa client được)", () => {
    assert.match(authSrc, /clientPrivileges:\s*\(\)\s*=>\s*false\s*,/);
    assert.equal(/clientPrivileges:\s*\(\)\s*=>\s*true/.test(authSrc), false);
  });

  test("grantTypes chỉ gồm authorization_code và refresh_token", () => {
    const match = authSrc.match(/grantTypes:\s*\[([^\]]*)\]/);
    assert.ok(match, "Thiếu grantTypes trong mcp(...)");
    const grants = match[1].split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
    assert.deepEqual(grants.sort(), ["authorization_code", "refresh_token"]);
    assert.equal(authSrc.includes("client_credentials"), false);
  });

  test("CIMD chỉ nhận client_id qua isAllowedCimdUrl (không nhận mọi origin)", () => {
    assert.match(
      authSrc,
      /isMetadataDocumentUrlAllowed:\s*\(\s*(\w+)\s*\)\s*=>\s*isAllowedCimdUrl\(\s*\1\s*\)/
    );
    assert.equal(/isMetadataDocumentUrlAllowed:\s*\(\s*\)\s*=>\s*true/.test(authSrc), false);
  });

  test("không bật đăng ký client động/không xác thực, hook before dùng consent guard", () => {
    assert.equal(/allowUnauthenticatedClientRegistration:\s*true/.test(authSrc), false);
    assert.equal(/allowDynamicClientRegistration:\s*true/.test(authSrc), false);
    assert.match(authSrc, /before:\s*connectorConsentGuard/);
  });
});

describe("T70 — admin thu hồi phiên / đổi vai phải xoá token và đồng ý OAuth", () => {
  const src = stripComments(readRepoFile("lib/admin/admin-queries.js"));

  test("deleteUserOAuthRecords xoá đủ 3 bảng theo userId", () => {
    const start = src.indexOf("async function deleteUserOAuthRecords(");
    assert.ok(start >= 0);
    const body = src.slice(start, src.indexOf("\n}", start));
    for (const table of ["oauthAccessToken", "oauthRefreshToken", "oauthConsent"]) {
      assert.match(
        body,
        new RegExp(`delete\\(${table}\\)\\.where\\(eq\\(${table}\\.userId, targetUserId\\)\\)`),
        `Thiếu xoá ${table}`
      );
    }
  });

  for (const name of ["revokeManagedUserSessions", "updateManagedUserRole"]) {
    test(`${name} gọi deleteUserOAuthRecords trong cùng transaction với xoá session`, () => {
      const body = exportedFunctionBody(src, name);
      assert.match(body, /db\.transaction\(async \(tx\)/);
      assert.match(body, /\.delete\(session\)/);
      assert.match(body, /await deleteUserOAuthRecords\(tx, targetUserId\)/);
    });
  }
});

describe("T70 — scripts/tao-client-oauth-dev.mjs từ chối chạy ở production", () => {
  test("NODE_ENV=production: thoát mã 1, báo lỗi production, không chạm DB", () => {
    const scriptPath = fileURLToPath(new URL("../scripts/tao-client-oauth-dev.mjs", import.meta.url));
    // Bỏ DATABASE_URL khỏi env để dù script bị sửa sai cũng không kết nối được PostgreSQL
    const env = { ...process.env, NODE_ENV: "production" };
    delete env.DATABASE_URL;
    delete env.BETTER_AUTH_URL;
    const result = spawnSync(process.execPath, [scriptPath], { env, encoding: "utf8", timeout: 20000 });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /production/);
    assert.equal(result.stdout.trim(), "", "Không được in client_id ở production");
  });

  test("tệp test này < 200 dòng", () => {
    const lines = readRepoFile("test/oauth-cau-hinh-chat.test.js").split(/\r?\n/).length;
    assert.ok(lines < 200);
  });
});
