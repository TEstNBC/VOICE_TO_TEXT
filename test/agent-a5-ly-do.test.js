// Test lý do A5 chặn bản nháp: orchestrator chuyển mã, view đổi sang tiếng Việt cố định, không lộ chuỗi lạ.

import test from "node:test";
import assert from "node:assert/strict";
import { describeAgentRun, describeIssueCodes } from "../lib/agents/agent-run-view.js";
import { runAgentChain } from "../lib/agents/orchestrator.js";

function fakeAgents(a5Result) {
  return {
    A1: async () => ({ points: ["Ho 3 ngày"] }),
    A2: async () => ({ labItems: [] }),
    A3: async () => ({ handwritingText: "", uncertainCount: 0 }),
    A4: async () => ({ draft: "- Ho 3 ngày [Nguồn: lời khám]" }),
    A5: async () => a5Result,
  };
}

test("orchestrator chuyển issueCodes của A5 khi bị chặn", async () => {
  const result = await runAgentChain({
    agents: fakeAgents({ passed: false, issueCodes: ["PII_FOUND", "RX_OR_DIAGNOSIS"] }),
  });
  assert.equal(result.status, "blocked");
  assert.deepEqual(result.issueCodes, ["PII_FOUND", "RX_OR_DIAGNOSIS"]);
  assert.equal(result.draft, undefined);
});

test("describeIssueCodes đổi mã sang đúng câu tiếng Việt", () => {
  assert.deepEqual(describeIssueCodes(["PII_FOUND", "RX_OR_DIAGNOSIS", "UNSOURCED_CLAIM"]), [
    "Có thông tin định danh (tên, số điện thoại...)",
    "Có chẩn đoán hoặc kê đơn",
    "Có ý không có trong nguồn",
  ]);
});

test("mã OTHER, A5_UNPARSEABLE, mã lạ và rỗng đều ra câu chung, không lộ chuỗi gốc", () => {
  const generic = "Không soát được, hãy thử lại";
  assert.deepEqual(describeIssueCodes(["OTHER"]), [generic]);
  assert.deepEqual(describeIssueCodes(["A5_UNPARSEABLE", "Nguyễn Văn A", 42, null]), [generic]);
  assert.deepEqual(describeIssueCodes([]), [generic]);
  assert.deepEqual(describeIssueCodes(undefined), [generic]);
  assert.deepEqual(describeIssueCodes(["__proto__", "toString"]), [generic]);
});

test("describeAgentRun chỉ gắn lý do cho bước A5 bị chặn", () => {
  const blocked = describeAgentRun({
    status: "blocked",
    steps: [
      { agentId: "A1", status: "ok", durationMs: 10, attempts: 1 },
      { agentId: "A5", status: "blocked", durationMs: 10, attempts: 1 },
    ],
    issueCodes: ["PII_FOUND", "Bản nháp có tên Nguyễn Văn A"],
  });
  const a5 = blocked.steps.find((s) => s.id === "A5");
  assert.deepEqual(a5.reasons, [
    "Có thông tin định danh (tên, số điện thoại...)",
    "Không soát được, hãy thử lại",
  ]);
  for (const step of blocked.steps.filter((s) => s.id !== "A5")) {
    assert.equal(step.reasons, undefined);
  }

  const passed = describeAgentRun({
    status: "ok",
    steps: [{ agentId: "A5", status: "ok", durationMs: 10, attempts: 1 }],
    issueCodes: ["PII_FOUND"],
  });
  assert.equal(passed.steps.find((s) => s.id === "A5").reasons, undefined);
});
