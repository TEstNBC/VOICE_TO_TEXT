// T37: client giữ issueCodes khi A5 chặn để giao diện hiện đúng lý do. Chỉ dùng dữ liệu giả.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { withExtraRunFields } from "../lib/agents/agent-run-request.js";
import { sanitizeAgentRunForResponse } from "../lib/agents/agent-run-response.js";
import { describeAgentRun } from "../lib/agents/agent-run-view.js";

const steps = [{ agentId: "A5", status: "blocked", durationMs: 10, attempts: 1 }];
const safeRun = (status) => ({ status, degraded: false, steps });
const reasonsOf = (run) => describeAgentRun(run).steps.find((step) => step.id === "A5").reasons;

describe("T37 — lý do A5 chặn phía client", () => {
  test("blocked + PII_FOUND: giao diện ra đúng lý do thông tin định danh", () => {
    const fromServer = sanitizeAgentRunForResponse({ status: "blocked", steps, issueCodes: ["PII_FOUND"] });
    const run = withExtraRunFields(safeRun("blocked"), fromServer);
    assert.deepEqual(run.issueCodes, ["PII_FOUND"]);
    assert.deepEqual(reasonsOf(run), ["Có thông tin định danh (tên, số điện thoại...)"]);
  });

  test("status ok thì không giữ issueCodes", () => {
    const run = withExtraRunFields(safeRun("ok"), { issueCodes: ["PII_FOUND"] });
    assert.equal("issueCodes" in run, false);
  });

  test("Lọc mã lạ, chuỗi tự do và giới hạn 10 mã", () => {
    const issueCodes = ["PII_FOUND", "chuỗi tự do", 7, null, {}, "x".repeat(61)];
    assert.deepEqual(withExtraRunFields(safeRun("blocked"), { issueCodes }).issueCodes, ["PII_FOUND"]);
    const many = Array.from({ length: 15 }, (_, i) => `CODE_${i}`);
    assert.equal(withExtraRunFields(safeRun("blocked"), { issueCodes: many }).issueCodes.length, 10);
  });

  test("Không có mã hợp lệ thì không thêm trường, giao diện báo câu chung", () => {
    for (const raw of [{}, { issueCodes: "PII_FOUND" }, { issueCodes: ["a b"] }]) {
      const run = withExtraRunFields(safeRun("blocked"), raw);
      assert.equal("issueCodes" in run, false);
      assert.deepEqual(reasonsOf(run), ["Không soát được, hãy thử lại"]);
    }
  });

  test("use-merge-draft dùng withExtraRunFields trên agentRun đã lọc", async () => {
    const { readFile } = await import("node:fs/promises");
    const code = await readFile(new URL("../hooks/use-merge-draft.js", import.meta.url), "utf8");
    assert.match(code, /withExtraRunFields\(sanitizeAgentRun\(data\.agentRun\), data\.agentRun[,)]/);
  });
});
