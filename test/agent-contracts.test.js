// Kiểm thử hợp đồng dữ liệu agent (T29 bước 1): đúng hình dạng, giới hạn độ dài, lỗi không lộ giá trị.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { AGENT_CONTRACTS, AGENT_IDS, GLOBAL_RUN_BUDGET_MS, validateAgentInput, validateAgentOutput } from "../lib/agents/contracts.js";

describe("T29 — hợp đồng dữ liệu agent", () => {
  test("1. có đủ 5 agent, mỗi agent có token và timeout dương", () => {
    assert.deepEqual(AGENT_IDS, ["A1", "A2", "A3", "A4", "A5"]);
    for (const id of AGENT_IDS) {
      assert.ok(AGENT_CONTRACTS[id].maxOutputTokens > 0, id);
      assert.ok(AGENT_CONTRACTS[id].timeoutMs > 0, id);
    }
  });

  test("2. ngân sách tổng 60 giây; mỗi timeout từng bước không vượt ngân sách; chạy tuần tự có thể vượt nên cần trần tổng", () => {
    assert.equal(GLOBAL_RUN_BUDGET_MS, 60000);
    for (const id of AGENT_IDS) assert.ok(AGENT_CONTRACTS[id].timeoutMs <= GLOBAL_RUN_BUDGET_MS, id);
    const { A1, A2, A3, A4, A5 } = AGENT_CONTRACTS;
    const sequentialWorstCase = A1.timeoutMs + Math.max(A2.timeoutMs, A3.timeoutMs) + A4.timeoutMs + A5.timeoutMs;
    assert.equal(sequentialWorstCase, 75000);
    assert.ok(sequentialWorstCase > GLOBAL_RUN_BUDGET_MS);
  });

  test("3. input hợp lệ được nhận, thiếu trường hoặc sai kiểu bị từ chối", () => {
    assert.equal(validateAgentInput("A1", { caseRef: "CA-001", speechText: "Ho khan." }).ok, true);
    assert.equal(validateAgentInput("A1", { caseRef: "CA-001" }).ok, false);
    assert.equal(validateAgentInput("A1", { caseRef: 1, speechText: "x" }).ok, false);
  });

  test("4. vượt độ dài tối đa bị từ chối và lỗi không chứa nội dung gốc", () => {
    const secret = "Trần Thị Mai";
    const res = validateAgentInput("A5", { caseRef: "CA-001", draft: secret.repeat(2000) });
    assert.equal(res.ok, false);
    assert.match(res.error, /input\.draft: vượt/);
    assert.equal(res.error.includes(secret), false);
  });

  test("5. output của A2 kiểm tra từng phần tử xét nghiệm, trường optional có thể vắng", () => {
    const good = { labItems: [{ name: "Glucose", value: "7,2", unit: "mmol/l" }] };
    assert.equal(validateAgentOutput("A2", good).ok, true);
    const bad = { labItems: [{ name: "Glucose" }] };
    const res = validateAgentOutput("A2", bad);
    assert.equal(res.ok, false);
    assert.match(res.error, /output\.labItems\[0\]\.value: thiếu trường/);
  });

  test("6. A5 chỉ nhận boolean và danh sách mã lỗi; số/chuỗi sai kiểu bị từ chối", () => {
    assert.equal(validateAgentOutput("A5", { passed: true, issueCodes: [] }).ok, true);
    assert.equal(validateAgentOutput("A5", { passed: "yes", issueCodes: [] }).ok, false);
    assert.equal(validateAgentOutput("A5", { passed: false, issueCodes: [1] }).ok, false);
  });

  test("7. agent không tồn tại bị từ chối", () => {
    assert.equal(validateAgentInput("A9", {}).ok, false);
    assert.equal(validateAgentOutput("A9", {}).ok, false);
  });
});
