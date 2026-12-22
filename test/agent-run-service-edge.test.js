// Kiểm thử T29 bước 5b (phần 2): lọc trắng metadata phản hồi, hành vi recordRun, createAgentSet và kiểm thử tĩnh route.
// Không gọi mạng, không cần DATABASE_URL, không import lib/db/index.js.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { validateAgentOutput } from "../lib/agents/contracts.js";
import { createAgentSet } from "../lib/agents/agent-set.js";
import { runAgentChainForUser } from "../lib/agents/agent-run-service.js";

const doctor1 = { id: "user_bacsi1_demo", role: "doctor" };
const liveEnv = { AGENT_CHAIN_ENABLED: "true", DEMO_MODE: "false", ANTHROPIC_API_KEY: "test-claude-key" };
const baseBody = { caseId: "CA-001", speechText: "Ho khan 3 ngày" };

// Bỏ comment dòng và khối trong mã JS nhưng giữ nguyên chuỗi ký tự
function stripJsComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\/|(["'`])(?:\\.|(?!\1)[\s\S])*\1|\/\/.*$/gm, (m, q) => (q ? m : ""));
}

describe("T29 bước 5b — bảo mật metadata, recordRun, createAgentSet và kiểm thử tĩnh route", () => {
  test("8. agentRun.steps chỉ giữ trường danh sách trắng và không rò rỉ nội dung khám hay câu lỗi tự do", async () => {
    const secret = "NOI-DUNG-KHAM-ABC";
    const freeError = "câu tiếng Việt tự do";
    const res = await runAgentChainForUser({
      user: doctor1,
      body: baseBody,
      env: liveEnv,
      runChain: async () => ({
        status: "error",
        degraded: true,
        text: secret,
        draft: secret,
        steps: [
          { agentId: "A1", status: "error", durationMs: 42, attempts: 2, draft: secret, text: secret, error: freeError },
          { agentId: "A2", status: "timeout", durationMs: 120, attempts: 1, draft: secret, error: "TIMEOUT_A2" },
        ],
      }),
    });

    assert.equal(res.status, 502);
    assert.deepEqual(res.body.agentRun.steps, [
      { agentId: "A1", status: "error", durationMs: 42, attempts: 2 },
      { agentId: "A2", status: "timeout", durationMs: 120, attempts: 1, error: "TIMEOUT_A2" },
    ]);
    const allowedKeys = new Set(["agentId", "status", "durationMs", "attempts", "error"]);
    for (const step of res.body.agentRun.steps) {
      assert.ok(Object.keys(step).every((k) => allowedKeys.has(k)));
    }
    const serialized = JSON.stringify(res.body);
    assert.equal(serialized.includes(secret), false);
    assert.equal(serialized.includes(freeError), false);
  });

  test("9. recordRun được gọi đúng 1 lần cho ca đã chạy chuỗi (ok, blocked, timeout, error) và không gọi khi bị từ chối sớm", async () => {
    for (const status of ["ok", "blocked", "timeout", "error"]) {
      const calls = [];
      const fakeResult = { status, degraded: false, steps: [], draft: "- Ho khan 3 ngày [Nguồn: ghi âm]" };
      await runAgentChainForUser({
        user: doctor1,
        body: baseBody,
        env: liveEnv,
        runChain: async () => fakeResult,
        recordRun: async (payload) => { calls.push(payload); },
      });
      assert.equal(calls.length, 1);
      assert.equal(calls[0].userId, doctor1.id);
      assert.equal(calls[0].caseRef, "CA-001");
      assert.equal(calls[0].result, fakeResult);
    }

    let earlyRecordCalls = 0;
    const countEarly = async () => { earlyRecordCalls += 1; };
    for (const [user, body, env, expected] of [
      [doctor1, baseBody, { AGENT_CHAIN_ENABLED: "false" }, 404],
      [{ id: "u", role: "admin" }, baseBody, liveEnv, 403],
      [doctor1, { caseId: "CA-004", speechText: "Ho" }, liveEnv, 403],
      [doctor1, { caseId: "CA-001", speechText: "" }, liveEnv, 400],
    ]) {
      const res = await runAgentChainForUser({ user, body, env, recordRun: countEarly });
      assert.equal(res.status, expected);
    }
    assert.equal(earlyRecordCalls, 0);
  });

  test("10. recordRun ném lỗi hoặc trả false không làm hỏng phản hồi 200 hay mã lỗi chuỗi", async () => {
    for (const recordRun of [async () => false, async () => { throw new Error("Lỗi kết nối DB giả lập"); }]) {
      const okRes = await runAgentChainForUser({
        user: doctor1,
        body: baseBody,
        env: liveEnv,
        runChain: async () => ({ status: "ok", degraded: false, steps: [], draft: "- Ho khan 3 ngày [Nguồn: ghi âm]" }),
        recordRun,
      });
      assert.equal(okRes.status, 200);

      const blockedRes = await runAgentChainForUser({
        user: doctor1,
        body: baseBody,
        env: liveEnv,
        runChain: async () => ({ status: "blocked", degraded: false, steps: [] }),
        recordRun,
      });
      assert.equal(blockedRes.status, 422);
    }
  });

  test("11. createAgentSet: A2 đạt hợp đồng từ computedLabs, A3 trả handwritingText không gọi mạng; A1/A4/A5 là hàm", async () => {
    let fetchCalls = 0;
    const agents = createAgentSet({
      payload: {
        computedLabs: [
          { name: "WBC", value: "11,2", unit: "G/L", reference: "4,0–10,0", flag: "high" },
          { name: "CRP", value: "6,5" },
        ],
        handwritingText: "Mạch 78 lần/phút, HA 120/80 mmHg",
      },
      env: liveEnv,
      fetchImpl: async () => {
        fetchCalls += 1;
        throw new Error("A2 và A3 không được gọi fetchImpl");
      },
    });

    assert.equal(typeof agents.A1, "function");
    assert.equal(typeof agents.A4, "function");
    assert.equal(typeof agents.A5, "function");

    const a2Out = await agents.A2({ caseRef: "CA-001", labText: "" });
    assert.deepEqual(validateAgentOutput("A2", a2Out), { ok: true });
    assert.deepEqual(a2Out.labItems, [
      { name: "WBC", value: "11,2", unit: "G/L", reference: "4,0–10,0" },
      { name: "CRP", value: "6,5" },
    ]);

    const a3Out = await agents.A3({ caseRef: "CA-001", imageRef: "" });
    assert.deepEqual(validateAgentOutput("A3", a3Out), { ok: true });
    assert.equal(a3Out.handwritingText, "Mạch 78 lần/phút, HA 120/80 mmHg");
    assert.equal(fetchCalls, 0);
  });

  test("12. kiểm thử tĩnh route (đã bỏ comment), không import lib/db ở service/set và biến mẫu .env.example", async () => {
    const [rawRoute, rawService, rawSet, envExample] = await Promise.all([
      readFile(new URL("../app/api/agent-runs/route.js", import.meta.url), "utf8"),
      readFile(new URL("../lib/agents/agent-run-service.js", import.meta.url), "utf8"),
      readFile(new URL("../lib/agents/agent-set.js", import.meta.url), "utf8"),
      readFile(new URL("../.env.example", import.meta.url), "utf8"),
    ]);

    const routeCode = stripJsComments(rawRoute);
    const postIdx = routeCode.indexOf("export async function POST");
    assert.ok(postIdx >= 0, "route phải xuất hàm POST");
    const postBody = routeCode.slice(postIdx);

    const flagIdx = postBody.search(/isAgentChainEnabled\s*\(|AGENT_CHAIN_ENABLED/);
    const headerIdx = postBody.indexOf("validateMergeRequestHeaders(");
    const sessionIdx = postBody.indexOf("getSessionUser(");
    assert.ok(flagIdx >= 0 && headerIdx >= 0 && sessionIdx >= 0);
    assert.ok(flagIdx < headerIdx, "cờ AGENT_CHAIN_ENABLED phải kiểm tra trước validateMergeRequestHeaders");
    assert.ok(flagIdx < sessionIdx, "cờ AGENT_CHAIN_ENABLED phải kiểm tra trước getSessionUser");
    assert.match(routeCode, /["']Cache-Control["']\s*:\s*["']no-store["']/);

    assert.doesNotMatch(stripJsComments(rawService), /lib\/db/);
    assert.doesNotMatch(stripJsComments(rawSet), /lib\/db/);
    assert.match(envExample, /^AGENT_CHAIN_ENABLED=false\r?$/m);
  });
});
