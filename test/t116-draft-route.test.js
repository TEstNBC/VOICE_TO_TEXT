// Kiểm thử T114/T116: handleDraftRequest (CSRF, JSON, danh sách nhà, quyền) với Request thật và kho giả; kiểm tĩnh route và an toàn nguồn.
import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { resetDraftLimitsForTest } from "../lib/draft-providers/draft-limits.js";
import { handleDraftRequest } from "../lib/draft-providers/draft-request.js";
import { ADMIN, DOCTOR1 } from "./mcp-helpers.js";
import { ENV, GOOD_LINE, KEY, draftWith, fakeFetch, jsonReply, makeStores, transcriptRow } from "./t116-helpers.js";

const URL_ = "http://localhost:3000/api/nhap-ai";
const req = (body, headers = {}, raw = null) =>
  new Request(URL_, {
    method: "POST",
    // Sau T98 CSRF fail-closed: yêu cầu hợp lệ phải có sec-fetch-site (hoặc Origin cùng nguồn)
    headers: { "content-type": "application/json", host: "localhost:3000", "sec-fetch-site": "same-origin", ...headers },
    body: raw ?? JSON.stringify(body),
  });
const handle = (request, over = {}) =>
  handleDraftRequest(request, {
    getUser: async () => DOCTOR1,
    ...makeStores([transcriptRow()]),
    env: ENV,
    fetchImpl: fakeFetch({ content: jsonReply(draftWith(GOOD_LINE)) }).impl,
    ...over,
  });
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("T116 — route /api/nhap-ai", () => {
  beforeEach(() => resetDraftLimitsForTest());

  test("200: đúng hợp đồng và no-store", async () => {
    const res = await handle(req({ caseId: "CA-001", provider: "fpt-llm" }));
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.deepEqual(await res.json(), { ok: true, provider: "fpt-llm", label: "FPT AI", removedCount: 0, link: "/?ca=CA-001&tab=claude" });
  });

  test("CSRF: khác nguồn 403, sai content-type 415, body quá lớn 413; chưa gọi FPT", async () => {
    const f = fakeFetch({ content: jsonReply(draftWith(GOOD_LINE)) });
    const over = { fetchImpl: f.impl };
    assert.equal((await handle(req({ caseId: "CA-001", provider: "fpt-llm" }, { origin: "http://evil.example" }), over)).status, 403);
    assert.equal((await handle(req({ caseId: "CA-001", provider: "fpt-llm" }, { "sec-fetch-site": "cross-site" }), over)).status, 403);
    // Vắng cả sec-fetch-site lẫn Origin: không xác định được nguồn thì từ chối (fail-closed)
    assert.equal((await handle(req({ caseId: "CA-001", provider: "fpt-llm" }, { "sec-fetch-site": "" }), over)).status, 403);
    assert.equal((await handle(req({ caseId: "CA-001", provider: "fpt-llm" }, { "content-type": "text/plain" }), over)).status, 415);
    const big = req({ caseId: "CA-001", pad: "x".repeat(4000) });
    assert.equal((await handle(big, over)).status, 413);
    assert.equal(f.calls.length, 0);
  });

  test("thiếu JSON / JSON hỏng / thiếu caseId / provider sai kiểu hoặc tên lạ: 400", async () => {
    assert.equal((await handle(req(null, {}, ""))).status, 400);
    assert.equal((await handle(req(null, {}, "{hỏng"))).status, 400);
    assert.equal((await handle(req({}))).status, 400);
    assert.equal((await handle(req({ caseId: 5, provider: "fpt-llm" }))).status, 400);
    for (const provider of [undefined, 5, "", "http://evil.example", "constructor", "__proto__", "FPT-LLM "]) {
      assert.equal((await handle(req({ caseId: "CA-001", provider }))).status, 400, String(provider));
    }
  });

  test("chưa đăng nhập 401; admin 403; nhà chưa bật 400 (không gọi mạng)", async () => {
    assert.equal((await handle(req({ caseId: "CA-001", provider: "fpt-llm" }), { getUser: async () => null })).status, 401);
    assert.equal((await handle(req({ caseId: "CA-001", provider: "fpt-llm" }), { getUser: async () => ADMIN })).status, 403);
    const f = fakeFetch();
    const off = await handle(req({ caseId: "CA-001", provider: "fpt-llm" }), { env: { ...ENV, DRAFT_PROVIDERS: "gemini" }, fetchImpl: f.impl });
    assert.equal(off.status, 400);
    assert.equal(f.calls.length, 0);
  });

  test("lỗi bất ngờ: 503 câu chung, không lộ nội dung", async () => {
    const res = await handle(req({ caseId: "CA-001", provider: "fpt-llm" }), { getUser: async () => { throw new Error("SECRET-SESSION"); } });
    assert.equal(res.status, 503);
    assert.doesNotMatch(await res.text(), /SECRET-SESSION/);
  });

  test("lỗi FPT qua route: 502, thân không chứa khóa", async () => {
    const res = await handle(req({ caseId: "CA-001", provider: "fpt-llm" }), { fetchImpl: fakeFetch({ status: 500 }).impl });
    assert.equal(res.status, 502);
    assert.equal((await res.text()).includes(KEY), false);
  });
});

describe("T116 — kiểm tĩnh", () => {
  test("route chỉ có POST, dùng handler + kho thật, không console", () => {
    const src = read("app/api/nhap-ai/route.js");
    assert.match(src, /export async function POST/);
    assert.doesNotMatch(src, /export async function (GET|PUT|PATCH|DELETE)/);
    assert.match(src, /handleDraftRequest/);
  });

  test("mã nguồn lib/draft-providers (cả adapters): không console, không đọc .env, dưới 200 dòng, không import tầng DB", () => {
    const dirs = ["../lib/draft-providers/", "../lib/draft-providers/adapters/"].map((p) => new URL(p, import.meta.url));
    const files = dirs.flatMap((dir) => readdirSync(dir).filter((n) => n.endsWith(".js")).map((n) => [dir, n]));
    for (const [dir, name] of files) {
      const src = readFileSync(new URL(name, dir), "utf8");
      assert.doesNotMatch(src, /console\./, name);
      assert.doesNotMatch(src, /readFileSync|["'`]\.env|drizzle|temp-queries|draft-queries/, name);
      assert.ok(src.split("\n").length < 200, name);
    }
  });

  test(".env.example: DRAFT_PROVIDERS rỗng (tắt hết), không có khóa thật", () => {
    const env = read(".env.example");
    assert.match(env, /^DRAFT_PROVIDERS=\r?$/m);
    for (const key of ["DRAFT_OPENAI_COMPAT_URL", "DRAFT_OPENAI_COMPAT_API_KEY", "DRAFT_OPENAI_COMPAT_MODEL", "DRAFT_OPENAI_COMPAT_LABEL", "GEMINI_DRAFT_MODEL", "ANTHROPIC_DRAFT_MODEL"]) {
      assert.match(env, new RegExp(`^${key}=`, "m"), key);
    }
  });
});

describe("T116 — /api/nhap-fpt tương thích (tĩnh)", () => {
  test("route cố định provider fpt-llm, chỉ POST", () => {
    const src = read("app/api/nhap-fpt/route.js");
    assert.match(src, /fixedProvider: "fpt-llm"/);
    assert.doesNotMatch(src, /export async function (GET|PUT|PATCH|DELETE)/);
  });
});
