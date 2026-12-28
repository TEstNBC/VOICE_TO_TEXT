// T104: giữ đường dẫn/tham số khi chuyển sang /login và chống open redirect qua ?next=.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server.js";
import { sanitizeNextPath, buildLoginPath } from "../lib/auth/safe-next-path.js";
import { buildReturnPath } from "../lib/doctor-initial-view.js";
import { proxy } from "../proxy.js";

const BYPASS = [
  "//evil.com", "///evil.com", "/\\evil.com", "\\evil.com", "\\\\evil.com",
  "http://evil.com", "https://evil.com/x", "javascript:alert(1)", "data:text/html,x",
  "/\t/evil.com", "/\n/evil.com", "/\r/evil.com", "/ /evil.com", "/\u0000/evil.com",
  "/%2f/evil.com", "/%2F/evil.com", "/%5cevil.com", "/%5Cevil.com", "%0d%0a", "/%0d%0aSet-Cookie:x=1",
  "/..//evil.com", "/.//evil.com", "/a/..//evil.com", "evil.com", "", " ", "/\u2028/x",
  "/login", "/login?next=/", "/login/x", "/api/auth/x", "/api", "/_next/static/x", "/LOGIN",
  "/" + "a".repeat(300), "/é", "/a\\b", "/?x=%2f%2fevil.com",
  "／／evil.com", "＼evil.com", "/․/x", "/／evil.com",
  null, undefined, 123, {}, ["/ok"], { toString: () => "/ok" },
];

test("sanitizeNextPath: chuỗi độc hại đều trả về /", () => {
  assert.ok(BYPASS.length >= 25);
  for (const raw of BYPASS) {
    assert.equal(sanitizeNextPath(raw), "/", `phải chặn: ${JSON.stringify(raw)}`);
  }
});

test("sanitizeNextPath: đường dẫn hợp lệ được giữ, bỏ hash", () => {
  assert.equal(sanitizeNextPath("/?ca=CA-001&tab=claude"), "/?ca=CA-001&tab=claude");
  assert.equal(sanitizeNextPath("/admin"), "/admin");
  assert.equal(sanitizeNextPath("/?ca=CA-002"), "/?ca=CA-002");
  assert.equal(sanitizeNextPath("/?ca=CA-001#x"), "/?ca=CA-001");
  assert.equal(sanitizeNextPath("/a/./b"), "/a/b");
});

test("sanitizeNextPath: kết quả luôn là đường dẫn một dấu / cùng origin", () => {
  for (const raw of BYPASS.concat(["/x", "/?a=b", "/x?u=http://evil.com", "/@evil.com", "/:@evil.com"])) {
    const out = sanitizeNextPath(raw);
    assert.ok(out.startsWith("/") && !out.startsWith("//") && !out.includes("\\"));
    assert.equal(new URL(out, "http://x.invalid").origin, "http://x.invalid");
  }
});

test("buildLoginPath: next là / thì /login trơn, ngược lại mã hóa next", () => {
  assert.equal(buildLoginPath("/"), "/login");
  assert.equal(buildLoginPath("//evil.com"), "/login");
  assert.equal(buildLoginPath("/?ca=CA-001&tab=claude"), "/login?next=%2F%3Fca%3DCA-001%26tab%3Dclaude");
});

test("buildReturnPath: chỉ giữ ca đúng mẫu và tab=claude", () => {
  assert.equal(buildReturnPath({ ca: "CA-001", tab: "claude" }), "/?ca=CA-001&tab=claude");
  assert.equal(buildReturnPath({ ca: ["CA-002"] }), "/?ca=CA-002");
  assert.equal(buildReturnPath({ ca: "//evil.com", tab: "x" }), "/");
  assert.equal(buildReturnPath(undefined), "/");
});

test("proxy: chưa có cookie thì redirect /login kèm next; ca thường không next", () => {
  const withParams = proxy(new NextRequest("http://localhost:3000/?ca=CA-001&tab=claude"));
  assert.equal(withParams.status, 307);
  const loc = new URL(withParams.headers.get("location"));
  assert.equal(loc.origin, "http://localhost:3000");
  assert.equal(loc.pathname, "/login");
  assert.equal(loc.searchParams.get("next"), "/?ca=CA-001&tab=claude");

  const admin = proxy(new NextRequest("http://localhost:3000/admin"));
  assert.equal(new URL(admin.headers.get("location")).searchParams.get("next"), "/admin");

  const plain = proxy(new NextRequest("http://localhost:3000/"));
  assert.equal(new URL(plain.headers.get("location")).pathname + new URL(plain.headers.get("location")).search, "/login");

  const evil = proxy(new NextRequest("http://localhost:3000/a%2f%2fb?x=1"));
  assert.equal(new URL(evil.headers.get("location")).search, "");
});

test("proxy: ngoại lệ /login và /api vẫn đi tiếp", () => {
  for (const path of ["/login?next=%2F", "/api/x", "/_next/x"]) {
    assert.equal(proxy(new NextRequest(`http://localhost:3000${path}`)).headers.get("location"), null);
  }
});

test("tĩnh: trang login dùng sanitizeNextPath, không dùng next thô; luồng OAuth giữ nguyên", () => {
  const src = readFileSync(new URL("../app/login/page.js", import.meta.url), "utf8");
  assert.match(src, /import \{ sanitizeNextPath \}/);
  assert.match(src, /redirectUrl = sanitizeNextPath\(rawNext\)/);
  assert.doesNotMatch(src, /redirectUrl = rawNext/);
  assert.match(src, /resolvePostLoginUrl\(data, true/);
  const page = readFileSync(new URL("../app/page.js", import.meta.url), "utf8");
  assert.match(page, /buildLoginPath\(buildReturnPath\(await searchParams\)\)/);
});

test("proxy: /oauth/dong-y giữ /login trơn như cũ", () => {
  const res = proxy(new NextRequest("http://localhost:3000/oauth/dong-y?sig=abc"));
  assert.equal(new URL(res.headers.get("location")).pathname + new URL(res.headers.get("location")).search, "/login");
});
