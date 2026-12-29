// T36: A2/A3 đọc lại ảnh chỉ để đối chiếu. Dữ liệu giả, không gọi mạng thật, không cần DATABASE_URL.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readAgentRunForm } from "../lib/agents/agent-run-form.js";
import { runAgentChainForUser } from "../lib/agents/agent-run-service.js";
import { MOCK_AGENTS } from "../lib/agents/mock-agents.js";
import { runAgentChain } from "../lib/agents/orchestrator.js";
import { firstFileText, startRereadCompare } from "../lib/agents/reread-runner.js";
import { validateMergeRequestHeaders } from "../lib/merge/request-validator.js";

const doctor = { id: "user_bacsi1_demo", role: "doctor" };
const liveEnv = { AGENT_CHAIN_ENABLED: "true", DEMO_MODE: "false", ANTHROPIC_API_KEY: "test-claude-key" };
const demoEnv = { ...liveEnv, DEMO_MODE: "true" };
const png = () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])], "a.png", { type: "image/png" });
const files = () => ({ handwritingImage: png(), labFile: png(), redactedConfirmed: "true" });
const payload = { handwritingText: "Huyết áp 999/99", computedLabs: [{ name: "Chỉ số giả", value: "1" }] };

const compare = (extra) =>
  startRereadCompare({
    payload,
    files: files(),
    env: demoEnv,
    user: doctor,
    caseId: "CA-001",
    fetchImpl: async () => assert.fail("không được gọi mạng"),
    ...extra,
  });

// fetch giả không bao giờ trả lời, ghi lại việc bị hủy
function hangingFetch() {
  const state = { calls: 0, aborted: 0 };
  state.fetchImpl = (_url, init) => {
    state.calls += 1;
    return new Promise(() => init.signal.addEventListener("abort", () => (state.aborted += 1)));
  };
  return state;
}

// Chạy orchestrator thật với A2/A3 thật (chuyển tiếp); A1/A4/A5 giả
async function runService({ sendFiles, fetchImpl, compareTimeoutMs, a1, a4Delay = 0, budgetMs }) {
  const seen = {};
  const res = await runAgentChainForUser({
    user: doctor,
    body: { caseId: "CA-001", speechText: "Ho khan 3 ngày", handwritingText: "Huyết áp 120/80" },
    files: sendFiles,
    env: liveEnv,
    fetchImpl,
    compareTimeoutMs,
    runChain: (args) =>
      runAgentChain({
        ...args,
        budgetMs,
        agents: {
          ...MOCK_AGENTS,
          ...(a1 ? { A1: a1 } : {}),
          A2: args.agents.A2,
          A3: args.agents.A3,
          A4: async (input) => {
            seen.a4 = input;
            await new Promise((resolve) => setTimeout(resolve, a4Delay));
            return { draft: "- Ho khan 3 ngày [Nguồn: ghi âm]" };
          },
        },
      }),
    recordRun: async (entry) => {
      seen.record = entry;
    },
  });
  const step = (id) => res.body.agentRun.steps.find((s) => s.agentId === id);
  return { res, seen, step };
}

describe("T36 — A2/A3 đối chiếu ảnh", () => {
  test("không có ảnh: không có compareWarnings, không gọi mạng", async () => {
    const fetchImpl = async () => assert.fail("không được gọi mạng");
    const { res, step } = await runService({ fetchImpl });
    assert.equal(res.status, 200);
    assert.equal("compareWarnings" in step("A2"), false);
    assert.equal("compareWarnings" in step("A3"), false);
  });

  test("DEMO_MODE có ảnh: có cảnh báo cho cả A2 và A3", async () => {
    const result = await compare();
    assert.ok(result.A2.length > 0);
    assert.ok(result.A3.length > 0);
  });

  test("không có gì để so (labItems rỗng, văn bản rỗng): không gọi model, không có khóa", async () => {
    const result = await compare({ env: liveEnv, payload: { computedLabs: [], handwritingText: " " } });
    assert.deepEqual(result, {});
  });

  test("nhiều tệp: chỉ so với phần Tệp 1", () => {
    assert.equal(firstFileText("HA 120/80"), "HA 120/80");
    assert.equal(firstFileText("=== Tệp 1 ===\nmột\n\n=== Tệp 2 ===\nhai"), "một");
    assert.equal(firstFileText("=== Tệp 2 ===\nhai"), null);
    assert.equal(firstFileText("ghi thêm\n=== Tệp 2 ===\nhai"), null);
  });

  test("văn bản duyệt không có phần Tệp 1: cảnh báo, không gọi model", async () => {
    const result = await compare({
      env: liveEnv,
      payload: { computedLabs: [], handwritingText: "=== Tệp 2 ===\nMạch 80" },
    });
    assert.deepEqual(result, { A3: ["Chưa đối chiếu được: văn bản duyệt không có phần của tệp 1."] });
  });

  test("không gửi ảnh viết tay thì không cảnh báo thiếu Tệp 1", async () => {
    const result = await compare({
      files: {},
      payload: { computedLabs: [], handwritingText: "=== Tệp 2 ===\nMạch 80" },
    });
    assert.deepEqual(result, {});
  });

  test("lỗi đọc ảnh: thành cảnh báo, chuỗi vẫn ok, A4 nhận bản duyệt, run-recorder không nhận cảnh báo", async () => {
    const fetchImpl = async () => {
      throw new TypeError("mạng giả lỗi");
    };
    const { res, seen, step } = await runService({ sendFiles: files(), fetchImpl });
    assert.equal(res.status, 200);
    assert.equal(res.body.agentRun.status, "ok");
    assert.equal(res.body.agentRun.degraded, false);
    // Payload không có xét nghiệm nên A2 bỏ qua đối chiếu
    assert.equal("compareWarnings" in step("A2"), false);
    assert.deepEqual(step("A3").compareWarnings, ["Không đọc lại được ảnh viết tay để đối chiếu."]);
    assert.equal(seen.a4.handwritingText, "Huyết áp 120/80");
    assert.equal(JSON.stringify(seen.record).includes("compareWarnings"), false);
  });

  test("chuỗi chậm sát trần + đối chiếu treo: không timeout vì đối chiếu, hết hạn thì cảnh báo và hủy", async () => {
    const hang = hangingFetch();
    // Thu nhỏ thời gian: trần chuỗi 400ms, chuỗi chạy ~300ms, hạn đối chiếu 500ms (cộng dồn sẽ vượt trần)
    const { res, step } = await runService({
      sendFiles: files(),
      fetchImpl: hang.fetchImpl,
      compareTimeoutMs: 500,
      a4Delay: 300,
      budgetMs: 400,
    });
    assert.equal(res.status, 200);
    assert.deepEqual(step("A3").compareWarnings, ["Đọc lại ảnh quá thời gian, chưa đối chiếu được."]);
    assert.equal(hang.aborted, 1);
  });

  test("chuỗi lỗi trước A2/A3: hủy đối chiếu, không chờ hết hạn", async () => {
    const hang = hangingFetch();
    const { res } = await runService({
      sendFiles: files(),
      fetchImpl: hang.fetchImpl,
      a1: async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        throw new Error("lỗi giả");
      },
    });
    assert.equal(res.status, 502);
    assert.equal(hang.aborted, hang.calls);
  });

  test("header multipart: chặn CSRF, giới hạn dung lượng; route chỉ JSON vẫn từ chối multipart", () => {
    const req = (extra) => ({
      url: "http://localhost/api/agent-runs",
      headers: new Headers({
        "content-type": "multipart/form-data; boundary=x",
        host: "localhost",
        "sec-fetch-site": "same-origin",
        ...extra,
      }),
    });
    const options = { multipartMaxBytes: 11 * 1024 * 1024 };
    assert.equal(validateMergeRequestHeaders(req(), options).ok, true);
    assert.equal(validateMergeRequestHeaders(req({ origin: "http://evil.test" }), options).status, 403);
    assert.equal(validateMergeRequestHeaders(req({ "sec-fetch-site": "cross-site" }), options).status, 403);
    assert.equal(validateMergeRequestHeaders(req({ "content-length": String(12 * 1024 * 1024) }), options).status, 400);
    assert.equal(validateMergeRequestHeaders(req()).status, 400);
  });

  test("đọc multipart: tách payload và tệp; thiếu payload, payload quá lớn, body quá lớn bị từ chối", async () => {
    const request = (fields) => {
      const form = new FormData();
      for (const [key, value] of Object.entries(fields)) form.append(key, value);
      return new Request("http://localhost/api/agent-runs", { method: "POST", body: form });
    };
    const ok = await readAgentRunForm(
      request({ payload: JSON.stringify({ caseId: "CA-001" }), handwritingImage: png(), redactedConfirmed: "true" })
    );
    assert.deepEqual(ok.body, { caseId: "CA-001" });
    assert.ok(ok.files.handwritingImage.size > 0);
    assert.equal(ok.files.labFile, undefined);
    assert.equal(ok.files.redactedConfirmed, "true");
    assert.equal((await readAgentRunForm(request({ labFile: png() }))).status, 400);
    const big = JSON.stringify({ speechText: "a".repeat(129 * 1024) });
    assert.equal((await readAgentRunForm(request({ payload: big }))).status, 400);
    assert.equal((await readAgentRunForm(request({ payload: "{}" }), 10)).status, 400);
  });
});
