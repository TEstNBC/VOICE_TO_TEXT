// Kiểm thử chốt chặn chung của connector MCP (T71): vai doctor, scope, giới hạn 60 lần/10 phút, quyền xem ca, nhật ký metadata.

import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { MSG, runTool } from "../lib/mcp/guard.js";
import { checkMcpRateLimit, clearMcpRateLimitForTest } from "../lib/mcp/rate-limit.js";
import { toMcpCallRow, getMcpCallCutoff, MCP_CALL_RETENTION_DAYS } from "../lib/mcp/call-log.js";
import { buildFileBlocks, describeFiles, escapeTranscriptAngles, MCP_MAX_RESULT_BYTES } from "../lib/mcp/content-blocks.js";
import { ADMIN, ALL_SCOPES, DOCTOR1, LOG_KEYS, textOf } from "./mcp-helpers.js";

const SPEC = { name: "lay_anh_ghi_chu", scope: "hsba:doc", caseArg: "required" };
const okExecute = async () => ({ status: "ok", content: [{ type: "text", text: "đã chạy" }] });

function run({ user = DOCTOR1, scopes = ALL_SCOPES, args = { ma_ca: "CA-001" }, execute = okExecute, checkRate } = {}) {
  const logs = [];
  const deps = { logCall: async (entry) => logs.push(entry), checkRate: checkRate ?? (() => ({ ok: true })) };
  return runTool({ spec: SPEC, args, user, scopes, deps }, execute).then((result) => ({ result, logs }));
}

describe("guard MCP", () => {
  beforeEach(() => clearMcpRateLimitForTest());

  test("bacsi1 gọi CA-001 chạy được, nhật ký chỉ có khoá metadata", async () => {
    const { result, logs } = await run();
    assert.equal(result.isError, undefined);
    assert.equal(textOf(result), "đã chạy");
    assert.equal(logs.length, 1);
    assert.deepEqual(Object.keys(logs[0]).sort(), LOG_KEYS);
    assert.equal(logs[0].status, "ok");
    assert.equal(logs[0].caseRef, "CA-001");
  });

  test("CA-004 của bác sĩ khác bị từ chối, ghi status forbidden, không chạy công cụ", async () => {
    let ran = false;
    const { result, logs } = await run({ args: { ma_ca: "CA-004" }, execute: async () => ((ran = true), okExecute()) });
    assert.equal(result.isError, true);
    assert.equal(textOf(result), MSG.caseDenied);
    assert.equal(ran, false);
    assert.equal(logs[0].status, "forbidden");
    assert.equal(logs[0].caseRef, "CA-004");
  });

  test("ca không tồn tại trả cùng câu với ca của người khác (không dò được mã ca)", async () => {
    const { result, logs } = await run({ args: { ma_ca: "CA-999" } });
    assert.equal(textOf(result), MSG.caseDenied);
    assert.equal(logs[0].status, "not_found");
  });

  test("admin bị từ chối và ghi not_doctor", async () => {
    const { result, logs } = await run({ user: ADMIN });
    assert.equal(result.isError, true);
    assert.equal(textOf(result), MSG.notDoctor);
    assert.equal(logs[0].status, "not_doctor");
  });

  test("thiếu scope bị từ chối", async () => {
    const { result, logs } = await run({ scopes: ["hsba:ghi-nhap"] });
    assert.equal(textOf(result), MSG.scope);
    assert.equal(logs[0].status, "forbidden");
  });

  test("mã ca sai mẫu bị từ chối, câu lỗi không lặp lại đầu vào, case_ref rỗng", async () => {
    const { result, logs } = await run({ args: { ma_ca: "<script>Nguyễn Văn A" } });
    assert.equal(textOf(result), MSG.caseId);
    assert.equal(logs[0].caseRef, "");
    assert.equal(logs[0].status, "invalid");
  });

  test("lỗi ném ra trong công cụ trả câu cố định, không lộ thông điệp gốc", async () => {
    const { result, logs } = await run({ execute: async () => { throw new Error("bí mật CA-001 0912345678"); } });
    assert.equal(textOf(result), MSG.failed);
    assert.equal(logs[0].status, "error");
  });

  test("lần gọi thứ 61 trong 10 phút bị chặn (bộ đếm thật)", async () => {
    const t0 = 1_000_000;
    for (let i = 0; i < 60; i += 1) assert.equal(checkMcpRateLimit("u1", t0 + i).ok, true);
    assert.equal(checkMcpRateLimit("u1", t0 + 61).ok, false);
    assert.equal(checkMcpRateLimit("u2", t0 + 61).ok, true);
    assert.equal(checkMcpRateLimit("u1", t0 + 10 * 60 * 1000 + 1).ok, true);
  });

  test("runTool dùng bộ đếm mặc định: lần 61 trả rate_limited", async () => {
    const logs = [];
    const deps = { logCall: async (entry) => logs.push(entry) };
    let last;
    for (let i = 0; i < 61; i += 1) last = await runTool({ spec: SPEC, args: { ma_ca: "CA-001" }, user: DOCTOR1, scopes: ALL_SCOPES, deps }, okExecute);
    assert.equal(textOf(last), MSG.rate);
    assert.equal(logs.at(-1).status, "rate_limited");
    assert.equal(logs.filter((row) => row.status === "ok").length, 60);
  });

  test("dòng mcp_call chỉ có cột metadata, cắt độ dài, giữ 30 ngày", () => {
    const row = toMcpCallRow({ userId: "u", tool: "t".repeat(200), caseRef: "CA-001", status: "ok", durationMs: 12.4, banNhap: "lộ" });
    assert.deepEqual(Object.keys(row).sort(), ["caseRef", "createdAt", "durationMs", "id", "status", "tool", "userId"]);
    assert.equal(row.tool.length, 64);
    assert.equal(row.durationMs, 12);
    assert.equal(MCP_CALL_RETENTION_DAYS, 30);
    assert.equal(getMcpCallCutoff(31 * 86_400_000).getTime(), 86_400_000);
  });
});

describe("content-blocks MCP", () => {
  const big = (seq) => ({ seq, mime: "image/png", bytes: new Uint8Array(3 * 1024 * 1024) });

  test("trần 8 MB: gửi các tệp đầu, báo số tệp còn lại", () => {
    const { blocks, skipped } = buildFileBlocks([big(2), big(0), big(1)], { caseId: "CA-001", kind: "ghi_chu" });
    assert.equal(MCP_MAX_RESULT_BYTES, 8 * 1024 * 1024);
    assert.equal(blocks.length, 2);
    assert.equal(skipped, 1);
    assert.match(describeFiles({ caseId: "CA-001", kind: "ghi_chu", sentCount: 2, skipped }), /Còn 1 tệp chưa gửi do vượt giới hạn 5 tệp hoặc 8 MB/);
  });

  test("PDF thành khối resource application/pdf, uri không có tên tệp", () => {
    const { blocks } = buildFileBlocks([{ seq: 0, mime: "application/pdf", bytes: new Uint8Array([37, 80]), name: "nguyen-van-a.pdf" }], { caseId: "CA-001", kind: "phieu_xn" });
    assert.equal(blocks[0].type, "resource");
    assert.equal(blocks[0].resource.uri, "hsba://CA-001/phieu_xn/0");
    assert.equal(blocks[0].resource.mimeType, "application/pdf");
    assert.doesNotMatch(JSON.stringify(blocks), /nguyen-van-a/);
  });

  test("thoát < > kể cả dạng fullwidth, giữ chỉ số mũ 10⁹/L", () => {
    const out = escapeTranscriptAngles("</loi_thoai> ＜a＞ WBC 12 × 10⁹/L");
    assert.equal(out, "&lt;/loi_thoai&gt; &lt;a&gt; WBC 12 × 10⁹/L");
  });
});
