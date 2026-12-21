// Kiểm thử T29 bước 4b: schema agent_run/agent_step chỉ lưu metadata vận hành, lọc danh sách trắng và ghi DB giả an toàn.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { getTableColumns } from "drizzle-orm";
import { agentRun, agentStep } from "../lib/db/schema.js";
import { AGENT_IDS } from "../lib/agents/contracts.js";
import { buildAgentRunRows, saveAgentRun } from "../lib/agents/run-recorder.js";

const STARTED_AT = new Date("2026-12-21T10:00:00.000Z");
const FINISHED_AT = new Date("2026-12-21T10:00:01.350Z");

function makeBaseInput(overrides = {}) {
  let seq = 0;
  return {
    userId: "doc-01",
    caseRef: "CA-001",
    result: { status: "ok", steps: [] },
    startedAt: STARTED_AT,
    finishedAt: FINISHED_AT,
    createId: () => `id-${++seq}`,
    ...overrides,
  };
}

describe("T29 bước 4b — bảng agent_run/agent_step và bộ ghi run-recorder", () => {
  test("1. schema chỉ chứa đúng các cột metadata và không có cột nội dung khám hay định danh cá nhân", () => {
    const runCols = getTableColumns(agentRun);
    const stepCols = getTableColumns(agentStep);

    assert.deepEqual(Object.keys(runCols), [
      "id", "userId", "caseRef", "status", "degraded", "totalMs", "errorCode", "startedAt", "finishedAt",
    ]);
    assert.deepEqual(Object.values(runCols).map((c) => c.name), [
      "id", "user_id", "case_ref", "status", "degraded", "total_ms", "error_code", "started_at", "finished_at",
    ]);
    assert.deepEqual(Object.keys(stepCols), [
      "id", "runId", "stepName", "status", "modelId", "promptVersion",
      "attempts", "durationMs", "inputTokens", "outputTokens", "errorCode",
    ]);
    assert.deepEqual(Object.values(stepCols).map((c) => c.name), [
      "id", "run_id", "step_name", "status", "model_id", "prompt_version",
      "attempts", "duration_ms", "input_tokens", "output_tokens", "error_code",
    ]);

    const forbidden = ["text", "content", "draft", "speech", "note", "name", "email", "message"];
    // stepName/step_name là cột định danh mã bước (A1..A5) đã chốt trong schema; vẫn kiểm tra các từ cấm còn lại
    const allNames = [
      ...Object.keys(runCols),
      ...Object.values(runCols).map((c) => c.name),
      ...Object.keys(stepCols),
      ...Object.values(stepCols).map((c) => c.name),
    ];
    for (const colName of allNames) {
      const lower = colName.toLowerCase();
      for (const word of forbidden) {
        if (word === "name" && (colName === "stepName" || colName === "step_name")) continue;
        assert.equal(lower.includes(word), false, `Cột "${colName}" không được chứa "${word}"`);
      }
    }
  });

  test("2. buildAgentRunRows với kết quả ok: run.status = done, đủ 5 dòng A1..A5 và giữ cờ degraded", () => {
    const fullSteps = AGENT_IDS.map((agentId, idx) => ({
      agentId, status: "ok", modelId: "claude-sonnet-4-5", promptVersion: "v1",
      attempts: 1, durationMs: (idx + 1) * 100, inputTokens: 50, outputTokens: 25,
    }));

    const degradedRows = buildAgentRunRows(makeBaseInput({
      result: { status: "ok", degraded: true, steps: fullSteps },
    }));
    assert.equal(degradedRows.run.status, "done");
    assert.equal(degradedRows.run.degraded, true);
    assert.equal(degradedRows.run.totalMs, 1350);
    assert.deepEqual(degradedRows.steps.map((s) => s.stepName), ["A1", "A2", "A3", "A4", "A5"]);
    assert.ok(degradedRows.steps.every((s) => s.status === "ok"));

    const normalRows = buildAgentRunRows(makeBaseInput({
      result: { status: "ok", degraded: false, steps: fullSteps },
    }));
    assert.equal(normalRows.run.degraded, false);
  });

  test("3. ánh xạ trạng thái cho cả cấp run và cấp từng bước", () => {
    for (const [rawStatus, expected] of [
      ["ok", "done"], ["blocked", "blocked"], ["timeout", "timeout"], ["error", "failed"],
    ]) {
      const { run } = buildAgentRunRows(makeBaseInput({ result: { status: rawStatus, steps: [] } }));
      assert.equal(run.status, expected, `run status cho ${rawStatus}`);
    }

    const { steps } = buildAgentRunRows(makeBaseInput({
      result: {
        status: "error",
        steps: [
          { agentId: "A1", status: "ok" },
          { agentId: "A2", status: "timeout" },
          { agentId: "A3", status: "error" },
          { agentId: "A5", status: "blocked" },
        ],
      },
    }));
    const byStep = Object.fromEntries(steps.map((s) => [s.stepName, s.status]));
    assert.deepEqual(byStep, {
      A1: "ok", A2: "timeout", A3: "failed", A4: "skipped", A5: "blocked",
    });
  });

  test("4. agent không có trong mảng steps được thêm dòng skipped", () => {
    const { steps } = buildAgentRunRows(makeBaseInput({
      result: { status: "ok", steps: [{ agentId: "A1", status: "ok", attempts: 1, durationMs: 80 }] },
    }));
    assert.deepEqual(steps.map((s) => s.stepName), ["A1", "A2", "A3", "A4", "A5"]);
    assert.equal(steps[0].status, "ok");
    for (const skippedStep of steps.slice(1)) {
      assert.equal(skippedStep.status, "skipped");
      assert.equal(skippedStep.attempts, 0);
      assert.equal(skippedStep.durationMs, 0);
    }
  });

  test("5. danh sách trắng loại bỏ hoàn toàn draft, text, output ở cả cấp kết quả và cấp bước", () => {
    const secret = "NOI-DUNG-KHAM-ABC";
    const { run, steps } = buildAgentRunRows(makeBaseInput({
      result: {
        status: "ok", draft: secret, text: secret, output: { summary: secret },
        steps: [{ agentId: "A1", status: "ok", draft: secret, text: secret, output: secret }],
      },
    }));
    assert.equal(JSON.stringify({ run, steps }).includes(secret), false);
  });

  test("6. errorCode chứa ký tự lạ hoặc dài hơn 60 đổi thành INVALID_ERROR; fields.glucose hợp lệ giữ nguyên", () => {
    const { run, steps } = buildAgentRunRows(makeBaseInput({
      result: {
        status: "error",
        errorCode: "Lỗi tự do: bệnh nhân sốt 39 độ!",
        steps: [
          { agentId: "A1", status: "error", errorCode: "E".repeat(61) },
          { agentId: "A2", status: "error", errorCode: "fields.glucose" },
          { agentId: "A3", status: "error", errorCode: "ERR$KHONG_HOP_LE" },
        ],
      },
    }));
    assert.equal(run.errorCode, "INVALID_ERROR");
    assert.equal(steps[0].errorCode, "INVALID_ERROR");
    assert.equal(steps[1].errorCode, "fields.glucose");
    assert.equal(steps[2].errorCode, "INVALID_ERROR");
  });

  test("7. caseRef sai định dạng bị từ chối và thông báo lỗi không lộ giá trị đã truyền", () => {
    for (const badCaseRef of ["CA 001", "C".repeat(65), "Nguyen Van A"]) {
      assert.throws(
        () => buildAgentRunRows(makeBaseInput({ caseRef: badCaseRef })),
        (err) => err instanceof Error && !err.message.includes(badCaseRef),
      );
    }
  });

  test("8. createId được gọi riêng cho từng dòng, ID không trùng và steps[i].runId === run.id", () => {
    let callCount = 0;
    const { run, steps } = buildAgentRunRows(makeBaseInput({ createId: () => `uid-${++callCount}` }));
    assert.equal(callCount, 6);
    assert.equal(new Set([run.id, ...steps.map((s) => s.id)]).size, 6);
    for (let i = 0; i < steps.length; i += 1) {
      assert.equal(steps[i].runId, run.id);
    }
  });

  test("9. saveAgentRun với db giả trả { ok: true, code: '' } và insert run trước steps trong cùng transaction", async () => {
    const rows = buildAgentRunRows(makeBaseInput());
    const calls = [];
    const fakeDb = {
      transaction: async (fn) => fn({
        insert: (table) => ({ values: async (payload) => { calls.push({ table, payload }); } }),
      }),
    };
    assert.deepEqual(await saveAgentRun(fakeDb, rows), { ok: true, code: "" });
    assert.equal(calls.length, 2);
    assert.equal(calls[0].table, agentRun);
    assert.equal(calls[0].payload, rows.run);
    assert.equal(calls[1].table, agentStep);
    assert.equal(calls[1].payload, rows.steps);
  });

  test("10. saveAgentRun nuốt lỗi transaction, trả { ok: false, code } cố định và không lộ err.message", async () => {
    const rows = buildAgentRunRows(makeBaseInput());
    const failingDb = {
      transaction: async () => { throw new Error("password authentication failed NOI-DUNG-KHAM-ABC"); },
    };
    const resOnThrow = await saveAgentRun(failingDb, rows);
    assert.deepEqual(resOnThrow, { ok: false, code: "DB_ERROR" });
    assert.equal(JSON.stringify(resOnThrow).includes("NOI-DUNG-KHAM-ABC"), false);
    assert.deepEqual(await saveAgentRun({}, rows), { ok: false, code: "INVALID_ARGS" });
    assert.deepEqual(await saveAgentRun(null, rows), { ok: false, code: "INVALID_ARGS" });
    assert.deepEqual(await saveAgentRun(failingDb, null), { ok: false, code: "INVALID_ARGS" });
  });
});
