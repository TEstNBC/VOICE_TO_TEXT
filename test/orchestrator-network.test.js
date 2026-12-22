// Kiểm thử retry lỗi mạng (code NETWORK) của bộ điều phối. Chỉ dùng dữ liệu giả, không gọi mạng thật.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { runAgentChain } from "../lib/agents/orchestrator.js";

const AGENTS = {
  A1: async () => ({ points: ["Ý khám giả lập CA-300"] }),
  A2: async () => ({ labItems: [{ name: "Glucose", value: "5.1" }] }),
  A3: async () => ({ handwritingText: "Ghi chú giả lập CA-300", uncertainCount: 0 }),
  A4: async () => ({ draft: "Bản nháp giả lập CA-300" }),
  A5: async () => ({ passed: true, issueCodes: [] }),
};
const INPUT = { speechText: "Lời khám giả CA-300", labText: "Xét nghiệm giả CA-300", imageRef: "anh-gia-ca-300" };
const networkError = () => Object.assign(new Error("Không thể kết nối"), { code: "NETWORK" });

describe("runAgentChain - lỗi mạng NETWORK", () => {
  test("lỗi NETWORK lần đầu rồi thành công: retry đúng 1 lần, attempts = 2", async () => {
    let calls = 0;
    const A4 = async () => {
      if ((calls += 1) === 1) throw networkError();
      return { draft: "Bản nháp sau khi nối lại CA-300" };
    };
    const result = await runAgentChain({ caseCode: "CA-300", input: INPUT, agents: { ...AGENTS, A4 } });
    assert.equal(result.status, "ok");
    assert.equal(calls, 2);
    assert.equal(result.steps.find((s) => s.agentId === "A4").attempts, 2);
  });

  test("lỗi NETWORK hai lần liên tiếp: dừng ở attempts = 2 với trạng thái error, không retry vô hạn", async () => {
    let calls = 0;
    const A4 = async () => {
      calls += 1;
      throw networkError();
    };
    const result = await runAgentChain({ caseCode: "CA-300", input: INPUT, agents: { ...AGENTS, A4 } });
    assert.equal(result.status, "error");
    assert.equal(calls, 2);
    assert.equal(result.steps.find((s) => s.agentId === "A4").error, "AGENT_ERROR");
  });
});
