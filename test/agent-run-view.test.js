// Unit test cho lib/agents/agent-run-view.js: kiểm tra nhãn tiếng Việt A1..A5, ánh xạ trạng thái, degraded và dữ liệu lỗi.

import test from "node:test";
import assert from "node:assert/strict";
import { describeAgentRun } from "../lib/agents/agent-run-view.js";

test("describeAgentRun trả đủ 5 bước A1..A5 đúng nhãn tiếng Việt, tone, số giây và retried", () => {
  const result = describeAgentRun({
    status: "ok",
    degraded: false,
    steps: [
      { agentId: "A5", status: "ok", durationMs: 420, attempts: 1 },
      { agentId: "A1", status: "ok", durationMs: 1260, attempts: 2 },
      { agentId: "A4", status: "timeout", durationMs: 15000, attempts: 2 },
      { agentId: "A2", status: "skipped", durationMs: 0, attempts: 0 },
      { agentId: "A3", status: "blocked", durationMs: 350, attempts: 1 },
    ],
  });

  assert.equal(result.degraded, false);
  assert.equal(result.summary, "");
  assert.equal(result.steps.length, 5);
  assert.deepEqual(
    result.steps.map((s) => [s.id, s.label, s.statusLabel, s.tone, s.seconds, s.retried]),
    [
      ["A1", "Làm sạch lời khám", "Xong", "ok", 1.3, true],
      ["A2", "Đọc phiếu xét nghiệm", "Bỏ qua", "muted", null, false],
      ["A3", "Đọc chữ viết tay", "Bị chặn", "alert", 0.4, false],
      ["A4", "Gộp bản nháp", "Quá giờ", "alert", 15, true],
      ["A5", "Soát an toàn", "Xong", "ok", 0.4, false],
    ]
  );
});

test("describeAgentRun ánh xạ failed và error thành Lỗi (tone alert), điền Bỏ qua cho agent vắng mặt", () => {
  const result = describeAgentRun({
    status: "error",
    degraded: true,
    steps: [
      { agentId: "A1", status: "failed", durationMs: 900, attempts: 1 },
      { agentId: "A4", status: "error", durationMs: 50, attempts: 1 },
    ],
  });

  assert.equal(result.degraded, true);
  assert.equal(result.summary, "Một số nguồn không được xử lý; hãy kiểm tra kỹ bản nháp.");
  assert.equal(result.steps[0].statusLabel, "Lỗi");
  assert.equal(result.steps[0].tone, "alert");
  assert.equal(result.steps[1].statusLabel, "Bỏ qua");
  assert.equal(result.steps[2].statusLabel, "Bỏ qua");
  assert.equal(result.steps[3].statusLabel, "Lỗi");
  assert.equal(result.steps[3].tone, "alert");
  assert.equal(result.steps[4].statusLabel, "Bỏ qua");
});

test("describeAgentRun không ném lỗi với dữ liệu thiếu hoặc sai kiểu và trả 5 dòng Bỏ qua", () => {
  const weirdInputs = [
    null,
    undefined,
    "invalid",
    123,
    {},
    { steps: "not-an-array" },
    { steps: [null, 42, { agentId: "A1", status: "la-lung", durationMs: -5, attempts: "2" }] },
  ];

  for (const input of weirdInputs) {
    const result = describeAgentRun(input);
    assert.equal(result.steps.length, 5);
    assert.equal(result.degraded, false);
    assert.equal(result.summary, "");
    for (const step of result.steps) {
      assert.equal(step.statusLabel, "Bỏ qua");
      assert.equal(step.tone, "muted");
      assert.equal(step.seconds, null);
      assert.equal(step.retried, false);
    }
  }
});
