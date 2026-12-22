// Kiểm thử T29 bước 4c: các ca biên của buildAgentRunRows, saveAgentRun và ràng buộc check/index trong schema.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { getTableConfig } from "drizzle-orm/pg-core";
import { agentRun, agentStep } from "../lib/db/schema.js";
import { AGENT_IDS } from "../lib/agents/contracts.js";
import { buildAgentRunRows, saveAgentRun } from "../lib/agents/run-recorder.js";

const STARTED_AT = new Date("2026-12-21T10:00:00.000Z");
const FINISHED_AT = new Date("2026-12-21T10:00:01.000Z");

function makeInput(overrides = {}) {
  let seq = 0;
  return {
    userId: "doc-01",
    caseRef: "CA-001",
    result: { status: "ok", steps: [] },
    startedAt: STARTED_AT,
    finishedAt: FINISHED_AT,
    createId: () => `edge-${++seq}`,
    ...overrides,
  };
}

describe("T29 bước 4c — các ca biên run-recorder và ràng buộc schema", () => {
  test("1. caseRef chỉ nhận CA-<1..6 chữ số>; giá trị sai ném lỗi và không lộ giá trị vào err.message", () => {
    const valid = buildAgentRunRows(makeInput({ caseRef: "CA-001" }));
    assert.equal(valid.run.caseRef, "CA-001");

    for (const badCaseRef of ["Nguyen-Van-A", "0912345678", "CA-", "CA-1234567", "ca-001"]) {
      assert.throws(
        () => buildAgentRunRows(makeInput({ caseRef: badCaseRef })),
        (err) => err instanceof Error && !err.message.includes(badCaseRef),
      );
    }
  });

  test("2. userId rỗng hoặc toàn khoảng trắng bị từ chối", () => {
    for (const badUserId of ["", "   ", "\t\n"]) {
      assert.throws(
        () => buildAgentRunRows(makeInput({ userId: badUserId })),
        (err) => err instanceof Error,
      );
    }
  });

  test("3. result thiếu steps vẫn sinh đủ 5 dòng A1..A5 ở trạng thái skipped", () => {
    const { steps } = buildAgentRunRows(makeInput({ result: { status: "ok" } }));
    assert.equal(steps.length, 5);
    assert.deepEqual(steps.map((s) => s.stepName), AGENT_IDS);
    assert.ok(steps.every((s) => s.status === "skipped"));
  });

  test("4. durationMs và attempts là NaN, Infinity, số âm hoặc chuỗi đều được ghi thành 0", () => {
    for (const badNumber of [NaN, Infinity, -Infinity, -5, "12", "abc"]) {
      const { steps } = buildAgentRunRows(makeInput({
        result: {
          status: "ok",
          steps: [{ agentId: "A1", status: "ok", durationMs: badNumber, attempts: badNumber }],
        },
      }));
      assert.equal(steps[0].durationMs, 0);
      assert.equal(steps[0].attempts, 0);
    }
  });

  test("5. startedAt là chuỗi lạ không ném lỗi, sinh Date hợp lệ và totalMs >= 0", () => {
    const { run } = buildAgentRunRows(makeInput({ startedAt: "khong-phai-ngay-hop-le" }));
    assert.ok(run.startedAt instanceof Date && !Number.isNaN(run.startedAt.getTime()));
    assert.ok(run.finishedAt instanceof Date && !Number.isNaN(run.finishedAt.getTime()));
    assert.ok(Number.isInteger(run.totalMs) && run.totalMs >= 0);
  });

  test("6. steps trùng agentId: bản cuối đè bản đầu theo hành vi hiện tại và vẫn đúng 5 dòng", () => {
    const { steps } = buildAgentRunRows(makeInput({
      result: {
        status: "ok",
        steps: [
          { agentId: "A1", status: "error", attempts: 1, durationMs: 110 },
          { agentId: "A1", status: "ok", attempts: 2, durationMs: 240 },
        ],
      },
    }));
    assert.equal(steps.length, 5);
    assert.deepEqual(steps.map((s) => s.stepName), AGENT_IDS);
    // stepByAgent.set ghi đè theo thứ tự duyệt nên phần tử A1 cuối cùng được giữ lại
    assert.equal(steps[0].status, "ok");
    assert.equal(steps[0].attempts, 2);
    assert.equal(steps[0].durationMs, 240);
  });

  test("7. trạng thái run timeout và bước blocked được giữ nguyên", () => {
    const { run, steps } = buildAgentRunRows(makeInput({
      result: {
        status: "timeout",
        steps: [{ agentId: "A1", status: "blocked" }, { agentId: "A2", status: "timeout" }],
      },
    }));
    assert.equal(run.status, "timeout");
    assert.equal(steps[0].status, "blocked");
    assert.equal(steps[1].status, "timeout");
  });

  test("8. saveAgentRun lọc err.code theo mẫu an toàn và không bao giờ lộ err.message", async () => {
    const rows = buildAgentRunRows(makeInput());
    const secret = "NOI-DUNG-KHAM-ABC";
    const makeFailingDb = (code) => ({
      transaction: async () => {
        const err = new Error(`Lỗi DB nhạy cảm: ${secret}`);
        err.code = code;
        throw err;
      },
    });

    const dupRes = await saveAgentRun(makeFailingDb("23505"), rows);
    assert.deepEqual(dupRes, { ok: false, code: "23505" });
    assert.equal(JSON.stringify(dupRes).includes(secret), false);

    for (const unsafeCode of ["CODE_QUA_10_KY_TU", "23-505", "ERR$LA", secret]) {
      const res = await saveAgentRun(makeFailingDb(unsafeCode), rows);
      assert.deepEqual(res, { ok: false, code: "DB_ERROR" });
      assert.equal(JSON.stringify(res).includes(secret), false);
    }
  });

  test("9. schema khai báo đủ các check constraint và unique index trên agent_run và agent_step", () => {
    const runConfig = getTableConfig(agentRun);
    const stepConfig = getTableConfig(agentStep);

    const runCheckNames = runConfig.checks.map((c) => c.name);
    assert.ok(runCheckNames.includes("agent_run_status_check"));

    const stepCheckNames = stepConfig.checks.map((c) => c.name);
    assert.ok(stepCheckNames.includes("agent_step_status_check"));
    assert.ok(stepCheckNames.includes("agent_step_name_check"));

    const uniqueStepIdx = stepConfig.indexes.find((idx) => idx.config.name === "agent_step_run_step_idx");
    assert.ok(uniqueStepIdx, "Phải có unique index agent_step_run_step_idx");
    assert.equal(uniqueStepIdx.config.unique, true);
  });
});
