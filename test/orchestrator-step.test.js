// Kiểm thử trực tiếp lib/agents/orchestrator-step.js (createTaggedError, executeStep).
// Chỉ dùng dữ liệu giả mã ca CA-*, không gọi mạng. Timeout dùng đồng hồ giả (mock timers) nên chạy tức thì.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { createTaggedError, executeStep } from "../lib/agents/orchestrator-step.js";
import { AGENT_CONTRACTS } from "../lib/agents/contracts.js";

const SECRET = "BI-MAT-KHAM-CA-300";
const A1_INPUT = { caseRef: "CA-300", speechText: `Lời khám giả ${SECRET}` };
const A1_OK = { points: ["Ý khám giả CA-300"] };
const flush = () => new Promise((resolve) => setImmediate(resolve));
const run = (agentFn, extra = {}) =>
  executeStep({ agentId: "A1", agentFn, agentInput: A1_INPUT, globalSignal: new AbortController().signal, ...extra });
const withStatus = (status) => Object.assign(new Error("lỗi giả"), { status });

describe("createTaggedError", () => {
  test("mã và message đều bằng code, là Error thật", () => {
    const err = createTaggedError("STEP_TIMEOUT");
    assert.ok(err instanceof Error);
    assert.equal(err.code, "STEP_TIMEOUT");
    assert.equal(err.message, "STEP_TIMEOUT");
  });
});

describe("executeStep - thành công và hợp đồng", () => {
  test("agent đúng hợp đồng: ok, attempts 1, output nguyên vẹn, nhận signal", async () => {
    let received;
    const r = await run(async (input, opts) => {
      received = { input, signal: opts.signal };
      return A1_OK;
    });
    assert.equal(r.ok, true);
    assert.equal(r.globalTimeout, false);
    assert.deepEqual(r.output, A1_OK);
    assert.deepEqual(r.step, { agentId: "A1", status: "ok", durationMs: r.step.durationMs, attempts: 1 });
    assert.equal(received.input, A1_INPUT);
    assert.equal(received.signal.aborted, false);
  });
  test("thiếu agentFn hoặc agentFn không phải hàm: AGENT_UNAVAILABLE, attempts 0", async () => {
    for (const fn of [undefined, null, "không phải hàm"]) {
      const r = await run(fn);
      assert.equal(r.ok, false);
      assert.equal(r.step.status, "error");
      assert.equal(r.step.attempts, 0);
      assert.equal(r.step.error, "AGENT_UNAVAILABLE");
    }
  });
  test("agentId không có trong hợp đồng: lỗi, attempts 0, không gọi agent", async () => {
    let calls = 0;
    const r = await run(async () => (calls += 1), { agentId: "A9" });
    assert.equal(r.ok, false);
    assert.equal(r.step.attempts, 0);
    assert.equal(r.step.error, "Agent không tồn tại.");
    assert.equal(calls, 0);
  });
  test("đầu vào sai hợp đồng: không gọi agent, lỗi chỉ nêu tên trường, không lộ giá trị", async () => {
    let calls = 0;
    const r = await run(async () => (calls += 1), { agentInput: { caseRef: "CA-300", speechText: 12345 } });
    assert.equal(r.ok, false);
    assert.equal(r.step.status, "error");
    assert.equal(r.step.attempts, 0);
    assert.equal(r.step.error, "input.speechText: phải là chuỗi");
    assert.equal(calls, 0);
  });
  test("đầu ra sai hợp đồng: không retry, lỗi nêu đường dẫn, không lộ giá trị, không có output", async () => {
    let calls = 0;
    const r = await run(async () => (calls += 1, { points: SECRET }));
    assert.equal(r.ok, false);
    assert.equal(calls, 1);
    assert.equal(r.step.attempts, 1);
    assert.equal(r.step.error, "output.points: phải là danh sách");
    assert.equal(r.output, undefined);
    assert.equal(JSON.stringify(r).includes(SECRET), false);
  });
});

describe("executeStep - retry lỗi tạm thời", () => {
  const transient = [
    ["status 429", () => withStatus(429)],
    ["status 500", () => withStatus(500)],
    ["status 599", () => withStatus(599)],
    ["statusCode 503", () => Object.assign(new Error("x"), { statusCode: 503 })],
    ["code NETWORK", () => Object.assign(new Error("x"), { code: "NETWORK" })],
    ["name TimeoutError", () => Object.assign(new Error("x"), { name: "TimeoutError" })],
  ];
  test("mỗi loại lỗi tạm thời: lần 1 lỗi, lần 2 thành công -> gọi 2 lần, attempts 2", async () => {
    for (const [label, makeErr] of transient) {
      let calls = 0;
      const r = await run(async () => {
        if ((calls += 1) === 1) throw makeErr();
        return A1_OK;
      });
      assert.equal(calls, 2, label);
      assert.equal(r.ok, true, label);
      assert.equal(r.step.attempts, 2, label);
    }
  });
  test("lỗi tạm thời liên tiếp: dừng sau đúng 2 lần gọi, AGENT_ERROR", async () => {
    let calls = 0;
    const r = await run(async () => (calls += 1, Promise.reject(withStatus(503))));
    assert.equal(calls, 2);
    assert.equal(r.step.attempts, 2);
    assert.equal(r.step.status, "error");
    assert.equal(r.step.error, "AGENT_ERROR");
  });

  const permanent = [
    ["Error thường", () => new Error("lỗi giả")],
    ["status 400", () => withStatus(400)],
    ["status 404", () => withStatus(404)],
    ["status 600", () => withStatus(600)],
    ['status chuỗi "503"', () => withStatus("503")],
  ];
  test("lỗi không tạm thời: KHÔNG retry, gọi 1 lần, attempts 1, AGENT_ERROR", async () => {
    for (const [label, makeErr] of permanent) {
      let calls = 0;
      const r = await run(async () => (calls += 1, Promise.reject(makeErr())));
      assert.equal(calls, 1, label);
      assert.equal(r.step.attempts, 1, label);
      assert.equal(r.step.error, "AGENT_ERROR", label);
    }
  });
});

describe("executeStep - timeout từng bước (mock timers)", () => {
  test("agent treo: hết timeoutMs của hợp đồng -> retry 1 lần -> STEP_TIMEOUT, signal bị hủy", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const signals = [];
    const hang = (_input, { signal }) => {
      signals.push(signal);
      return new Promise(() => {});
    };
    const p = run(hang);
    await flush();
    t.mock.timers.tick(AGENT_CONTRACTS.A1.timeoutMs - 1);
    await flush();
    assert.equal(signals.length, 1, "chưa tới hạn thì chưa retry");
    t.mock.timers.tick(1);
    await flush();
    assert.equal(signals.length, 2, "retry đúng 1 lần");
    t.mock.timers.tick(AGENT_CONTRACTS.A1.timeoutMs);
    const r = await p;
    assert.equal(r.ok, false);
    assert.equal(r.globalTimeout, false);
    assert.equal(r.step.status, "timeout");
    assert.equal(r.step.attempts, 2);
    assert.equal(r.step.error, "STEP_TIMEOUT");
    assert.ok(signals.every((s) => s.aborted));
  });
  test("lần 1 timeout, lần 2 trả kết quả: ok, attempts 2", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    let calls = 0;
    const p = run(() => ((calls += 1) === 1 ? new Promise(() => {}) : Promise.resolve(A1_OK)));
    await flush();
    t.mock.timers.tick(AGENT_CONTRACTS.A1.timeoutMs);
    const r = await p;
    assert.equal(r.ok, true);
    assert.equal(r.step.attempts, 2);
  });
});

describe("executeStep - hủy tổng (globalSignal)", () => {
  test("abort khi agent đang chạy: globalTimeout, status timeout, không retry, không có error", async () => {
    const ctl = new AbortController();
    let calls = 0;
    const p = run(() => (calls += 1, new Promise(() => {})), { globalSignal: ctl.signal });
    await flush();
    ctl.abort();
    const r = await p;
    assert.equal(r.ok, false);
    assert.equal(r.globalTimeout, true);
    assert.equal(r.step.status, "timeout");
    assert.equal(r.step.attempts, 1);
    assert.equal("error" in r.step, false);
    assert.equal(calls, 1);
  });
  test("đã abort từ trước: không gọi agent, attempts 0, globalTimeout", async () => {
    const ctl = new AbortController();
    ctl.abort();
    let calls = 0;
    const r = await run(async () => (calls += 1), { globalSignal: ctl.signal });
    assert.equal(r.globalTimeout, true);
    assert.equal(r.step.status, "timeout");
    assert.equal(r.step.attempts, 0);
    assert.equal(calls, 0);
  });
});

describe("executeStep - không rò nội dung khám", () => {
  test("kết quả bước chỉ có agentId/status/durationMs/attempts(/error), không chứa input/output", async () => {
    const ok = await run(async () => ({ points: [`Ý ${SECRET}`] }));
    assert.deepEqual(Object.keys(ok.step).sort(), ["agentId", "attempts", "durationMs", "status"]);
    assert.equal(JSON.stringify(ok.step).includes(SECRET), false);
    const bad = await run(() => Promise.reject(new Error(`lỗi chứa ${SECRET}`)));
    assert.deepEqual(Object.keys(bad.step).sort(), ["agentId", "attempts", "durationMs", "error", "status"]);
    assert.equal(JSON.stringify(bad).includes(SECRET), false);
  });
});
