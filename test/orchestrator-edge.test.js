// Kiểm thử bổ sung các ca biên cho bộ điều phối chuỗi agent (retry, degraded, dừng sớm, rò rỉ lỗi).
// Chỉ dùng dữ liệu giả với mã ca (CA-*), không gọi mạng và không dùng khóa API.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { runAgentChain } from "../lib/agents/orchestrator.js";

const SAMPLE_INPUT = {
  speechText: "Lời khám giả lập mã ca CA-200: đau họng nhẹ 2 ngày, không sốt.",
  labText: "Xét nghiệm giả lập mã ca CA-200: Glucose 5.1 mmol/L.",
  imageRef: "anh-viet-tay-gia-ca-200",
};

const FAST_AGENTS = {
  A1: async () => ({ points: ["Ý khám giả lập CA-200"] }),
  A2: async () => ({ labItems: [{ name: "Glucose", value: "5.1" }] }),
  A3: async () => ({ handwritingText: "Ghi chú giả lập CA-200", uncertainCount: 0 }),
  A4: async () => ({ draft: "Bản nháp tổng hợp giả lập CA-200" }),
  A5: async () => ({ passed: true, issueCodes: [] }),
};

describe("runAgentChain - các ca biên bổ sung", () => {
  test("1. lỗi status 429 ở lần đầu rồi thành công: retry đúng 1 lần, attempts = 2", async () => {
    let calls = 0;
    const A1 = async () => {
      if ((calls += 1) === 1) throw Object.assign(new Error("Too Many Requests"), { status: 429 });
      return { points: ["Ý giả sau khi qua giới hạn tốc độ"] };
    };
    const result = await runAgentChain({ caseCode: "CA-201", input: SAMPLE_INPUT, agents: { ...FAST_AGENTS, A1 } });
    assert.equal(result.status, "ok");
    assert.equal(calls, 2);
    assert.equal(result.steps[0].status, "ok");
    assert.equal(result.steps[0].attempts, 2);
  });

  test("2. lỗi status 503 hai lần liên tiếp: attempts = 2, bước error, kết quả error", async () => {
    let calls = 0;
    const A1 = async () => {
      calls += 1;
      throw Object.assign(new Error("Service Unavailable"), { status: 503 });
    };
    const result = await runAgentChain({ caseCode: "CA-202", input: SAMPLE_INPUT, agents: { ...FAST_AGENTS, A1 } });
    assert.equal(result.status, "error");
    assert.equal(calls, 2);
    assert.equal(result.steps[0].status, "error");
    assert.equal(result.steps[0].attempts, 2);
    assert.equal(result.steps[0].error, "AGENT_ERROR");
    assert.equal("draft" in result, false);
  });

  test("3. agent ném Error không có status: không retry, attempts = 1, error AGENT_ERROR", async () => {
    let calls = 0;
    const A1 = async () => {
      calls += 1;
      throw new Error("Unexpected runtime failure");
    };
    const result = await runAgentChain({ caseCode: "CA-203", input: SAMPLE_INPUT, agents: { ...FAST_AGENTS, A1 } });
    assert.equal(result.status, "error");
    assert.equal(calls, 1);
    assert.equal(result.steps[0].status, "error");
    assert.equal(result.steps[0].attempts, 1);
    assert.equal(result.steps[0].error, "AGENT_ERROR");
  });

  test("4. đầu ra sai hợp đồng: không retry, attempts = 1, bước error", async () => {
    let calls = 0;
    const A1 = async () => {
      calls += 1;
      return { points: "sai-kieu-du-lieu" };
    };
    const result = await runAgentChain({ caseCode: "CA-204", input: SAMPLE_INPUT, agents: { ...FAST_AGENTS, A1 } });
    assert.equal(result.status, "error");
    assert.equal(calls, 1);
    assert.equal(result.steps[0].status, "error");
    assert.equal(result.steps[0].attempts, 1);
    assert.match(result.steps[0].error, /^output\.points:/);
  });

  test("5. A2 hoặc A3 lỗi thì A4 vẫn chạy với degraded = true; cả hai tốt thì degraded = false", async () => {
    let a4Calls = 0;
    let lastA4Input = null;
    const A4 = async (a4In) => {
      a4Calls += 1;
      lastA4Input = a4In;
      return { draft: "Bản nháp thiếu nguồn giả lập CA-205" };
    };

    const a2Failed = await runAgentChain({
      caseCode: "CA-205",
      input: SAMPLE_INPUT,
      agents: { ...FAST_AGENTS, A2: async () => { throw new Error("A2 lỗi"); }, A4 },
    });
    assert.equal(a2Failed.status, "ok");
    assert.equal(a2Failed.degraded, true);
    assert.equal(a4Calls, 1);
    assert.deepEqual(lastA4Input.labItems, []);

    const a3Failed = await runAgentChain({
      caseCode: "CA-205",
      input: SAMPLE_INPUT,
      agents: { ...FAST_AGENTS, A3: async () => { throw new Error("A3 lỗi"); }, A4 },
    });
    assert.equal(a3Failed.status, "ok");
    assert.equal(a3Failed.degraded, true);
    assert.equal(a4Calls, 2);
    assert.equal(lastA4Input.handwritingText, "");

    const bothOk = await runAgentChain({ caseCode: "CA-205", input: SAMPLE_INPUT, agents: { ...FAST_AGENTS, A4 } });
    assert.equal(bothOk.status, "ok");
    assert.equal(bothOk.degraded, false);
  });

  test("6. A4 lỗi thì A5 không được gọi", async () => {
    let a5Calls = 0;
    const result = await runAgentChain({
      caseCode: "CA-206",
      input: SAMPLE_INPUT,
      agents: {
        ...FAST_AGENTS,
        A4: async () => { throw new Error("A4 lỗi"); },
        A5: async () => ((a5Calls += 1), { passed: true, issueCodes: [] }),
      },
    });
    assert.equal(result.status, "error");
    assert.equal(a5Calls, 0);
    assert.deepEqual(result.steps.map((s) => s.agentId), ["A1", "A2", "A3", "A4"]);
  });

  test("7. A1 lỗi thì A2, A3, A4, A5 đều không được gọi", async () => {
    const calls = { A2: 0, A3: 0, A4: 0, A5: 0 };
    const result = await runAgentChain({
      caseCode: "CA-207",
      input: SAMPLE_INPUT,
      agents: {
        A1: async () => { throw new Error("A1 lỗi"); },
        A2: async () => ((calls.A2 += 1), { labItems: [] }),
        A3: async () => ((calls.A3 += 1), { handwritingText: "", uncertainCount: 0 }),
        A4: async () => ((calls.A4 += 1), { draft: "Nháp giả" }),
        A5: async () => ((calls.A5 += 1), { passed: true, issueCodes: [] }),
      },
    });
    assert.equal(result.status, "error");
    assert.deepEqual(calls, { A2: 0, A3: 0, A4: 0, A5: 0 });
    assert.deepEqual(result.steps.map((s) => s.agentId), ["A1"]);
  });

  test("8. truyền agents nhưng thiếu agent thì báo AGENT_UNAVAILABLE, không rơi về mock", async () => {
    const missingA4 = { A1: FAST_AGENTS.A1, A2: FAST_AGENTS.A2, A3: FAST_AGENTS.A3, A5: FAST_AGENTS.A5 };
    const resRequired = await runAgentChain({ caseCode: "CA-208", input: SAMPLE_INPUT, agents: missingA4 });
    assert.equal(resRequired.status, "error");
    const stepA4 = resRequired.steps.find((s) => s.agentId === "A4");
    assert.equal(stepA4.status, "error");
    assert.equal(stepA4.error, "AGENT_UNAVAILABLE");
    assert.equal(stepA4.attempts, 0);

    // Kiểm tra cả nhánh tùy chọn A2: thiếu A2 không được lấy dữ liệu giả từ mockA2
    let receivedLabs = null;
    const resOptional = await runAgentChain({
      caseCode: "CA-208",
      input: SAMPLE_INPUT,
      agents: {
        A1: FAST_AGENTS.A1,
        A3: FAST_AGENTS.A3,
        A4: async (a4In) => ((receivedLabs = a4In.labItems), { draft: "Nháp không có A2" }),
        A5: FAST_AGENTS.A5,
      },
    });
    assert.equal(resOptional.status, "ok");
    assert.equal(resOptional.degraded, true);
    assert.equal(resOptional.steps.find((s) => s.agentId === "A2").error, "AGENT_UNAVAILABLE");
    assert.deepEqual(receivedLabs, []);
  });

  test("9. agent ném Error chứa chuỗi nhạy cảm thì chuỗi đó không xuất hiện trong kết quả", async () => {
    const secret = "CHUOI-NHAY-CAM-XYZ";
    const resA1 = await runAgentChain({
      caseCode: "CA-209",
      input: SAMPLE_INPUT,
      agents: { ...FAST_AGENTS, A1: async () => { throw new Error(secret); } },
    });
    assert.equal(resA1.status, "error");
    assert.equal(JSON.stringify(resA1).includes(secret), false);

    const resA2 = await runAgentChain({
      caseCode: "CA-209",
      input: SAMPLE_INPUT,
      agents: { ...FAST_AGENTS, A2: async () => { throw new Error(secret); } },
    });
    assert.equal(resA2.status, "ok");
    assert.equal(JSON.stringify(resA2).includes(secret), false);
  });
});
