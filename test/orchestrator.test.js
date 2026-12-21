// Kiểm thử đơn vị cho bộ điều phối chuỗi agent A1 -> (A2 || A3) -> A4 -> A5.
// Chỉ dùng dữ liệu giả với mã ca (CA-*), không gọi mạng và không cần khóa API.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { AGENT_CONTRACTS, GLOBAL_RUN_BUDGET_MS } from "../lib/agents/contracts.js";
import { runAgentChain } from "../lib/agents/orchestrator.js";

const SAMPLE_INPUT = {
  speechText: "Lời khám giả lập mã ca CA-101: ho khan nhẹ 3 ngày, không sốt.",
  labText: "Xét nghiệm giả lập mã ca CA-101: Glucose 5.2 mmol/L.",
  imageRef: "anh-viet-tay-gia-ca-101",
};

const FAST_AGENTS = {
  A1: async () => ({ points: ["Ý khám giả lập CA-101"] }),
  A2: async () => ({ labItems: [{ name: "Glucose", value: "5.2" }] }),
  A3: async () => ({ handwritingText: "Ghi chú giả lập CA-101", uncertainCount: 0 }),
  A4: async () => ({ draft: "Bản nháp tổng hợp giả lập CA-101" }),
  A5: async () => ({ passed: true, issueCodes: [] }),
};

// Thu thập đệ quy mọi chuỗi khác rỗng trong một giá trị bất kỳ
function collectNonEmptyStrings(value, bucket = []) {
  if (typeof value === "string" && value.length > 0) bucket.push(value);
  else if (Array.isArray(value)) value.forEach((item) => collectNonEmptyStrings(item, bucket));
  else if (value && typeof value === "object") {
    Object.values(value).forEach((item) => collectNonEmptyStrings(item, bucket));
  }
  return bucket;
}

describe("runAgentChain", () => {
  test("1. chạy chuỗi đầy đủ với mock mặc định trả status ok và có draft", async () => {
    const result = await runAgentChain({ caseCode: "CA-101", input: SAMPLE_INPUT });
    assert.equal(result.status, "ok");
    assert.equal(result.degraded, false);
    assert.ok(typeof result.draft === "string" && result.draft.includes("CA-101"));
    assert.deepEqual(result.steps.map((s) => s.agentId), ["A1", "A2", "A3", "A4", "A5"]);
    assert.ok(result.steps.every((s) => s.status === "ok" && s.attempts === 1));
  });

  test("2. đảm bảo thứ tự A1 -> (A2 song song A3) -> A4 -> A5", async () => {
    const events = [];
    let started = 0;
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    // Cổng đồng bộ bắt buộc cả A2 và A3 cùng bắt đầu trước khi bước nào kết thúc
    const enterParallel = async (label) => {
      events.push(`${label}:start`);
      if ((started += 1) === 2) release();
      await gate;
      events.push(`${label}:end`);
    };

    const result = await runAgentChain({
      caseCode: "CA-102",
      input: SAMPLE_INPUT,
      budgetMs: 2000,
      agents: {
        A1: async () => (events.push("A1:start", "A1:end"), { points: ["Ý giả CA-102"] }),
        A2: async () => (await enterParallel("A2"), { labItems: [] }),
        A3: async () => (await enterParallel("A3"), { handwritingText: "", uncertainCount: 0 }),
        A4: async () => (events.push("A4:start", "A4:end"), { draft: "Nháp giả CA-102" }),
        A5: async () => (events.push("A5:start", "A5:end"), { passed: true, issueCodes: [] }),
      },
    });

    assert.equal(result.status, "ok");
    const idx = (tag) => events.indexOf(tag);
    assert.ok(idx("A1:end") < idx("A2:start") && idx("A1:end") < idx("A3:start"));
    assert.ok(Math.max(idx("A2:start"), idx("A3:start")) < Math.min(idx("A2:end"), idx("A3:end")));
    assert.ok(idx("A4:start") > Math.max(idx("A2:end"), idx("A3:end")));
    assert.ok(idx("A5:start") > idx("A4:end") && events.at(-1) === "A5:end");
  });

  test("3. A5 báo không đạt thì trả blocked và không có draft", async () => {
    const agents = { ...FAST_AGENTS, A5: async () => ({ passed: false, issueCodes: ["PII_FOUND"] }) };
    const result = await runAgentChain({ caseCode: "CA-103", input: SAMPLE_INPUT, agents });
    assert.equal(result.status, "blocked");
    assert.equal("draft" in result, false);
    assert.equal(result.steps.at(-1).status, "blocked");
  });

  test("4. agent lỗi 503 lần đầu rồi thành công thì retry đúng 1 lần (attempts = 2)", async () => {
    let calls = 0;
    const A1 = async () => {
      if ((calls += 1) === 1) throw Object.assign(new Error("Unavailable"), { status: 503 });
      return { points: ["Ý giả sau khi thử lại"] };
    };
    const result = await runAgentChain({ caseCode: "CA-104", input: SAMPLE_INPUT, agents: { ...FAST_AGENTS, A1 } });
    assert.equal(result.status, "ok");
    assert.equal(calls, 2);
    assert.equal(result.steps[0].attempts, 2);
  });

  test("5. agent lỗi 400 không retry, attempts = 1 và trạng thái error", async () => {
    let calls = 0;
    const A1 = async () => {
      calls += 1;
      throw Object.assign(new Error("Bad Request"), { status: 400 });
    };
    const result = await runAgentChain({ caseCode: "CA-105", input: SAMPLE_INPUT, agents: { ...FAST_AGENTS, A1 } });
    assert.equal(result.status, "error");
    assert.equal(calls, 1);
    assert.equal(result.steps[0].attempts, 1);
    assert.equal(result.steps[0].status, "error");
  });

  test("6. agent treo quá timeoutMs thì bước đó nhận trạng thái timeout, không chờ vô hạn", async () => {
    const prevTimeout = AGENT_CONTRACTS.A1.timeoutMs;
    AGENT_CONTRACTS.A1.timeoutMs = 20;
    let receivedAbort = false;
    try {
      const A1 = (_in, { signal }) =>
        new Promise((_, reject) => {
          signal.addEventListener("abort", () => ((receivedAbort = true), reject(signal.reason)));
        });
      const result = await runAgentChain({ caseCode: "CA-106", input: SAMPLE_INPUT, agents: { ...FAST_AGENTS, A1 } });
      assert.equal(receivedAbort, true);
      assert.equal(result.steps[0].status, "timeout");
      assert.equal(result.steps[0].attempts, 2);
    } finally {
      AGENT_CONTRACTS.A1.timeoutMs = prevTimeout;
    }
  });

  test("7. tổng thời gian vượt ngân sách GLOBAL_RUN_BUDGET_MS thì dừng với status timeout", async () => {
    assert.equal(GLOBAL_RUN_BUDGET_MS, 60000);
    let a1Aborted = false;
    let a2Called = false;
    const agents = {
      ...FAST_AGENTS,
      // Lắng nghe signal để dọn ngay timer khi bị hủy bởi trần tổng, tránh để timer treo sau test
      A1: (_in, { signal }) =>
        new Promise((resolve, reject) => {
          const timer = setTimeout(() => resolve({ points: [] }), 200);
          signal.addEventListener("abort", () => {
            a1Aborted = true;
            clearTimeout(timer);
            reject(signal.reason);
          }, { once: true });
        }),
      A2: async () => ((a2Called = true), { labItems: [] }),
    };
    const result = await runAgentChain({ caseCode: "CA-107", input: SAMPLE_INPUT, budgetMs: 25, agents });
    assert.equal(result.status, "timeout");
    assert.equal(a1Aborted, true);
    assert.equal(a2Called, false);
    assert.equal("draft" in result, false);
  });

  test("8. đầu vào sai hình dạng báo lỗi kiểm tra và không lộ giá trị đầu vào", async () => {
    const secretMarker = "CHUOI_NHAY_CAM_GIA_CA_108";
    for (const badSpeech of [[secretMarker], secretMarker.repeat(600)]) {
      const result = await runAgentChain({ caseCode: "CA-108", input: { speechText: badSpeech }, agents: FAST_AGENTS });
      assert.equal(result.status, "error");
      const msg = result.steps[0].error;
      assert.equal(typeof msg, "string");
      assert.ok(msg.length > 0 && !msg.includes(secretMarker));
    }
  });

  test("9. steps không chứa nội dung khám ngay cả khi agent echo lại input vào output", async () => {
    const clinicalInputs = ["ECHO_LOI_KHAM_CA_109", "ECHO_XET_NGHIEM_CA_109", "echo-anh-viet-tay-ca-109"];
    const [speechText, labText, imageRef] = clinicalInputs;
    // Cho các agent lặp lại nguyên văn input trong output để assert thực sự phát hiện được nếu steps lộ dữ liệu
    const echoAgents = {
      A1: async (x) => ({ points: [x.speechText] }),
      A2: async (x) => ({ labItems: [{ name: x.labText, value: "5.4" }] }),
      A3: async (x) => ({ handwritingText: x.imageRef, uncertainCount: 0 }),
      A4: async (x) => ({ draft: [x.points[0], x.labItems[0].name, x.handwritingText].join(" | ") }),
      A5: async () => ({ passed: true, issueCodes: [] }),
    };
    const result = await runAgentChain({ caseCode: "CA-109", input: { speechText, labText, imageRef }, agents: echoAgents });
    assert.equal(result.status, "ok");
    assert.ok(clinicalInputs.every((txt) => result.draft.includes(txt)));
    const serializedSteps = JSON.stringify(result.steps);
    const stepStrings = collectNonEmptyStrings(result.steps);
    assert.ok(stepStrings.length > 0);
    for (const txt of clinicalInputs) {
      assert.equal(serializedSteps.includes(txt), false);
      assert.ok(stepStrings.every((str) => !txt.includes(str) && !str.includes(txt)));
    }
  });
});
