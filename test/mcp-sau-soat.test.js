// Kiểm thử bổ sung T71 sau soát: loadDoctorUser, parseScopes, đi qua createMcpFetchHandler bằng Request 2026-07-28,
// dọn mcp_call trong temp:purge, đếm tệp vượt 5, script thu-mcp không in token. Kho/user/DB giả, không mạng.

import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { loadDoctorUser, purgeOldMcpCalls } from "../lib/mcp/call-log.js";
import { CONNECTOR_SCOPES, parseScopes } from "../lib/mcp/scopes.js";
import { MCP_MAX_REQUEST_BYTES, createMcpFetchHandler } from "../lib/mcp/server.js";
import { buildFileBlocks } from "../lib/mcp/content-blocks.js";
import { clearMcpRateLimitForTest } from "../lib/mcp/rate-limit.js";
import { main as purgeMain, runTempPurge } from "../scripts/xoa-nguon-tam.mjs";
import { buildMcpRequest, main as thuMcpMain, summarizeToolResult } from "../scripts/thu-mcp.mjs";
import { DOCTOR1, makeDeps } from "./mcp-helpers.js";

const URL_MCP = "http://localhost:3000/api/mcp";

// dbClient giả cho select().from().where().limit() trả rows cố định, ghi lại có được gọi không
function fakeSelectDb(rows) {
  const calls = { select: 0 };
  const chain = { from: () => chain, where: () => chain, limit: async () => rows };
  return { calls, select: () => ((calls.select += 1), chain) };
}

describe("loadDoctorUser và parseScopes", () => {
  test("doctor -> {id, role}; admin, không thấy, sub rỗng hoặc > 128 ký tự -> null", async () => {
    assert.deepEqual(await loadDoctorUser("user_bacsi1_demo", { dbClient: fakeSelectDb([{ id: "user_bacsi1_demo", role: "doctor", email: "x" }]) }), { id: "user_bacsi1_demo", role: "doctor" });
    assert.equal(await loadDoctorUser("user_admin_demo", { dbClient: fakeSelectDb([{ id: "user_admin_demo", role: "admin" }]) }), null);
    assert.equal(await loadDoctorUser("khong_co", { dbClient: fakeSelectDb([]) }), null);
    for (const sub of ["", "   ", "a".repeat(129), undefined, 42]) {
      const db = fakeSelectDb([{ id: "x", role: "doctor" }]);
      assert.equal(await loadDoctorUser(sub, { dbClient: db }), null);
      assert.equal(db.calls.select, 0, "không được truy vấn DB với sub sai");
    }
  });

  test("chỉ giữ hsba:doc, hsba:ghi-nhap; loại offline_access và scope lạ", () => {
    assert.deepEqual(CONNECTOR_SCOPES, ["hsba:doc", "hsba:ghi-nhap"]);
    assert.deepEqual(parseScopes("offline_access hsba:ghi-nhap  admin hsba:doc openid"), ["hsba:doc", "hsba:ghi-nhap"]);
    assert.deepEqual(parseScopes("offline_access hsba:doc:all hsba"), []);
    assert.deepEqual(parseScopes(["hsba:doc"]), []);
    assert.deepEqual(parseScopes(undefined), []);
  });
});

describe("createMcpFetchHandler với Request 2026-07-28", () => {
  beforeEach(() => clearMcpRateLimitForTest());
  const { deps, logs } = makeDeps();
  const handler = createMcpFetchHandler(deps);
  const auth = (scopes) => ({ authInfo: { token: "", clientId: "c", scopes, extra: { user: DOCTOR1 } } });
  const post = (headers, body) => new Request(URL_MCP, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers }, body });

  test("tools/list trả đủ 6 công cụ", async () => {
    const res = await handler.fetch(buildMcpRequest({ url: URL_MCP, method: "tools/list" }), auth(CONNECTOR_SCOPES));
    assert.equal(res.status, 200);
    const names = (await res.json()).result.tools.map((tool) => tool.name);
    assert.equal(names.length, 6);
    assert.ok(names.includes("ghi_nhap_hsba"));
  });

  test("thiếu header mcp-method -> 400; initialize kiểu 2025 -> 400", async () => {
    const req = buildMcpRequest({ url: URL_MCP, method: "tools/list" });
    const headers = Object.fromEntries(req.headers);
    delete headers["mcp-method"];
    const noMethod = await handler.fetch(post(headers, await req.text()), auth(CONNECTOR_SCOPES));
    assert.equal(noMethod.status, 400);
    const init = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "x", version: "1" } } };
    const legacy = await handler.fetch(post({}, JSON.stringify(init)), auth(CONNECTOR_SCOPES));
    assert.equal(legacy.status, 400);
  });

  test("thân request > 512 KB -> 413", async () => {
    const big = "a".repeat(MCP_MAX_REQUEST_BYTES + 10);
    const res = await handler.fetch(buildMcpRequest({ url: URL_MCP, method: "tools/call", params: { name: "ghi_nhap_hsba", arguments: { ma_ca: "CA-001", ban_nhap: big } } }), auth(CONNECTOR_SCOPES));
    assert.equal(res.status, 413);
  });

  test("thiếu hsba:ghi-nhap gọi ghi_nhap_hsba -> 403, không ghi kho; CA-004 -> isError + log forbidden", async () => {
    const call = (name, args, scopes) => handler.fetch(buildMcpRequest({ url: URL_MCP, method: "tools/call", params: { name, arguments: args } }), auth(scopes));
    const denied = await call("ghi_nhap_hsba", { ma_ca: "CA-001", ban_nhap: "x" }, ["hsba:doc"]);
    assert.equal(denied.status, 403);
    assert.equal(deps.draftStore.saved.length, 0);
    const other = await (await call("lay_loi_thoai", { ma_ca: "CA-004" }, CONNECTOR_SCOPES)).json();
    assert.equal(other.result.isError, true);
    assert.equal(logs.at(-1).status, "forbidden");
  });
});

describe("dọn mcp_call, đếm tệp vượt 5, script thu-mcp", () => {
  test("purgeOldMcpCalls xoá dòng cũ hơn 30 ngày và trả số dòng", async () => {
    let cutoff = null;
    const dbClient = { delete: () => ({ where: (cond) => ((cutoff = cond), { returning: async () => [{ id: 1 }, { id: 2 }] }) }) };
    assert.equal(await purgeOldMcpCalls({ dbClient, nowMs: 40 * 86_400_000 }), 2);
    assert.ok(cutoff);
  });

  test("temp:purge in thêm dòng mcp_call; lỗi bảng này không lộ SQL; main nạp call-log", async () => {
    const [logs, errs] = [[], []];
    const ok = await runTempPurge({ databaseUrl: "postgres://mock", purgeSources: async () => 1, purgeDrafts: async () => 0, purgeMcpCalls: async () => 4, log: (m) => logs.push(m), error: (m) => errs.push(m) });
    assert.equal(ok, 0);
    assert.equal(logs.at(-1), "Đã xoá 4 dòng nhật ký connector cũ quá hạn (mcp_call).");
    const fail = await runTempPurge({ databaseUrl: "postgres://mock", purgeSources: async () => 1, purgeDrafts: async () => 0, purgeMcpCalls: async () => { throw new Error("sql secret"); }, log: () => {}, error: (m) => errs.push(m) });
    assert.equal(fail, 1);
    assert.deepEqual(errs, ["Không xoá được mcp_call."]);
    let mcpCalled = 0;
    const code = await purgeMain({
      env: { DATABASE_URL: "postgres://mock" },
      loadModules: async () => [{ pool: { end: async () => {} } }, { purgeExpired: async () => 0 }, { purgeExpiredDrafts: async () => 0 }, { purgeOldMcpCalls: async () => ((mcpCalled += 1), 0) }],
      error: () => {},
    });
    assert.equal(code, 0);
    assert.equal(mcpCalled, 1);
  });

  test("7 tệp: gửi 5, 2 tệp vượt giới hạn số tệp tính vào skipped", () => {
    const sources = Array.from({ length: 7 }, (_, seq) => ({ seq, mime: "image/png", bytes: new Uint8Array([seq + 1]) }));
    const { blocks, skipped } = buildFileBlocks(sources, { caseId: "CA-001", kind: "ghi_chu" });
    assert.equal(blocks.length, 5);
    assert.equal(skipped, 2);
  });

  test("thu-mcp: gửi đủ header, không in token, mặc định không in văn bản", async () => {
    const req = buildMcpRequest({ url: URL_MCP, token: "tok_bi_mat", method: "tools/call", params: { name: "lay_loi_thoai" } });
    assert.equal(req.headers.get("mcp-method"), "tools/call");
    assert.equal(req.headers.get("mcp-name"), "lay_loi_thoai");
    assert.equal(req.headers.get("mcp-protocol-version"), "2026-07-28");
    const result = { content: [{ type: "text", text: "lời thoại giả" }, { type: "image", data: Buffer.from([1, 2, 3]).toString("base64"), mimeType: "image/png" }] };
    assert.equal(summarizeToolResult("lay_anh_ghi_chu", result), "lay_anh_ghi_chu · isError=false · 2 khối [text:19B, image:3B]");
    assert.match(summarizeToolResult("x", result, { hien: true }), /lời thoại giả/);

    const printed = [];
    const fakeFetch = async (request) => {
      const body = JSON.parse(await request.text());
      const result = body.method === "tools/list" ? { tools: [{ name: "danh_sach_ca" }] } : { content: [{ type: "text", text: "nội dung giả" }] };
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }), { status: 200 });
    };
    assert.equal(await thuMcpMain({ env: { MCP_TOKEN: "tok_bi_mat" }, argv: [], fetchImpl: fakeFetch, log: (m) => printed.push(m) }), 0);
    assert.doesNotMatch(printed.join("\n"), /tok_bi_mat|nội dung giả/);
    assert.equal(await thuMcpMain({ env: {}, argv: [], fetchImpl: fakeFetch, log: () => {} }), 1);
  });
});
