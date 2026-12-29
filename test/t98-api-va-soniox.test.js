// Kiểm thử T98: 10 route API bọc try/catch trả 503 cố định + no-store, và Soniox đọc JSON giới hạn 16KB.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateSonioxKeyRequest } from "../lib/soniox/key-service.js";

const NextResponse = {
  json: (body, init = {}) => ({ body, status: init.status ?? 200, headers: init.headers }),
};
const boom = async () => { throw new Error("lỗi gốc bí mật: kết nối DB 10.0.0.5"); };
const okHeaders = () => ({ ok: true });

function loadRoute(rel, deps) {
  const code = readFileSync(new URL(`../${rel}`, import.meta.url), "utf8")
    .replace(/^import\s+[\s\S]*?from\s+"[^"]+";?/gm, "")
    .replace(/^import\s+"[^"]+";?/gm, "")
    .replace(/^export\s+/gm, "");
  const names = Object.keys(deps);
  const factory = new Function(
    ...names,
    `${code}\nreturn { GET: typeof GET === "function" ? GET : undefined, POST: typeof POST === "function" ? POST : undefined, PUT: typeof PUT === "function" ? PUT : undefined, PATCH: typeof PATCH === "function" ? PATCH : undefined, DELETE: typeof DELETE === "function" ? DELETE : undefined };`
  );
  return factory(...names.map((n) => deps[n]));
}

function makeRequest(method = "POST") {
  const init = { method, headers: { "content-type": "application/json" } };
  if (method !== "GET") init.body = "{}";
  return new Request("http://localhost/api/test", init);
}

const ROUTES = [
  ["app/api/admin/overview/route.js", "GET"],
  ["app/api/admin/users/route.js", "POST"],
  ["app/api/agent-runs/route.js", "POST"],
  ["app/api/doc-chu/route.js", "POST"],
  ["app/api/doc-phieu-xn/route.js", "POST"],
  ["app/api/ghi-chu-viet-tay/route.js", "GET"],
  ["app/api/ghi-chu-viet-tay/route.js", "PUT"],
  ["app/api/gop-ho-so/route.js", "POST"],
  ["app/api/loc-trieu-chung/route.js", "POST"],
  ["app/api/mau-word/route.js", "GET"],
  ["app/api/xuat-word/route.js", "POST"],
];

describe("T98-5: route API bọc try/catch", () => {
  for (const [rel, method] of ROUTES) {
    test(`${rel} (${method}): lỗi bất ngờ → 503 cố định, no-store`, async () => {
      const deps = {
        NextResponse,
        getSessionUser: boom,
        validateAdminMutationHeaders: okHeaders,
        validateMergeRequestHeaders: okHeaders,
        validateOcrRequestHeaders: okHeaders,
        isAgentChainEnabled: () => true,
        createUserByAdmin: boom,
        patchUserByAdmin: boom,
        saveHandwritingNote: boom,
        deleteHandwritingNote: boom,
        loadHandwritingNote: boom,
        handwritingNoteStore: {},
        NOTE_MAX_BODY_BYTES: 1024,
      };
      const handler = loadRoute(rel, deps)[method];
      const res = await handler(makeRequest(method), { params: Promise.resolve({ id: "CA-001" }) });
      assert.equal(res.status, 503, `${rel} ${method}`);
      assert.equal(res.headers["Cache-Control"], "no-store");
      assert.equal(typeof res.body.error, "string");
      assert.equal(JSON.stringify(res.body).includes("bí mật"), false);
    });
  }

  test("agent-runs: lỗi giữa chuỗi agent vẫn gọi release() rồi trả 503", async () => {
    let released = false;
    const route = loadRoute("app/api/agent-runs/route.js", {
      NextResponse,
      isAgentChainEnabled: () => true,
      validateMergeRequestHeaders: okHeaders,
      getSessionUser: async () => ({ id: "u1", role: "doctor" }),
      checkOcrDoctorAuth: () => null,
      checkAiApiMode: () => null,
      readBoundedJsonBody: async () => ({ ok: true, body: { caseId: "CA-001" } }),
      readAgentRunForm: async () => ({ ok: false }),
      AGENT_RUN_MAX_MULTIPART_BYTES: 1024,
      tryAcquireRun: () => () => { released = true; },
      runAgentChainForUser: async () => { throw new Error("lỗi bí mật"); },
      persistAgentRunMetadata: async () => {},
      buildAgentRunRows: () => [],
      saveAgentRun: async () => {},
      db: {},
    });
    const res = await route.POST(makeRequest("POST"));
    assert.equal(res.status, 503);
    assert.equal(res.headers["Cache-Control"], "no-store");
    assert.equal(released, true);
  });
});

describe("T98-6: validateSonioxKeyRequest giới hạn body JSON", () => {
  const baseHeaders = { origin: "https://app.local", "content-type": "application/json" };

  test("sai Content-Type → 415", async () => {
    const req = new Request("https://app.local/api/soniox-key", {
      method: "POST",
      headers: { origin: "https://app.local", "content-type": "text/plain" },
      body: "{}",
    });
    const res = await validateSonioxKeyRequest(req);
    assert.equal(res.ok, false);
    assert.equal(res.status, 415);
  });

  test("Content-Length vượt 16KB → 413 trước khi đọc body", async () => {
    const res = await validateSonioxKeyRequest({
      url: "https://app.local/api/soniox-key",
      headers: new Headers({ ...baseHeaders, "content-length": "20000" }),
      body: null,
      text: async () => "{}",
    });
    assert.equal(res.ok, false);
    assert.equal(res.status, 413);
  });

  test("body chunked vượt 16KB → 413; chunk nhỏ hợp lệ vẫn qua", async () => {
    const makeStreamReq = (bytes) => {
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(bytes.subarray(0, 10));
          controller.enqueue(bytes.subarray(10));
          controller.close();
        },
      });
      return new Request("https://app.local/api/soniox-key", {
        method: "POST",
        headers: baseHeaders,
        body: stream,
        duplex: "half",
      });
    };
    const big = new TextEncoder().encode(JSON.stringify({ caseId: "CA-001", pad: "a".repeat(20000) }));
    const tooBig = await validateSonioxKeyRequest(makeStreamReq(big));
    assert.equal(tooBig.ok, false);
    assert.equal(tooBig.status, 413);

    const small = new TextEncoder().encode(JSON.stringify({ caseId: "CA-001" }));
    const okRes = await validateSonioxKeyRequest(makeStreamReq(small));
    assert.equal(okRes.ok, true);
    assert.deepEqual(okRes.body, { caseId: "CA-001" });
  });
});
