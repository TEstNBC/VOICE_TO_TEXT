// Kiểm thử T29 bước 5c (biên): các tình huống biên của describeAgentRun và ràng buộc tĩnh chặt cho whitelist/luồng hủy.
// Bổ sung cho test/agent-run-ui.test.js, giữ mỗi tệp gọn dưới 200 dòng, không cần trình duyệt và không gọi mạng.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describeAgentRun } from "../lib/agents/agent-run-view.js";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Đọc mã nguồn và bỏ toàn bộ chú thích JS để chỉ kiểm phần thực thi
function readExecutableCode(relPath) {
  const raw = fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8");
  return raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

describe("T29 bước 5c — Các ca biên giao diện chuỗi agent", () => {
  test("1. describeAgentRun chuẩn hóa chữ hoa/thường, khoảng trắng, sắp đúng A1..A5 và giữ bản ghi đầu khi trùng agentId", () => {
    const result = describeAgentRun({
      steps: [
        { agentId: " a5 ", status: " OK ", durationMs: 250, attempts: 1 },
        { agentId: "a1", status: "ok", durationMs: 1500, attempts: 1 },
        { agentId: "A1", status: "failed", durationMs: 9999, attempts: 3 },
        { agentId: "  a3", status: "  Blocked ", durationMs: 410, attempts: 2 },
      ],
    });

    assert.deepEqual(
      result.steps.map((s) => [s.id, s.statusLabel, s.tone, s.seconds, s.retried]),
      [
        ["A1", "Xong", "ok", 1.5, false],
        ["A2", "Bỏ qua", "muted", null, false],
        ["A3", "Bị chặn", "alert", 0.4, true],
        ["A4", "Bỏ qua", "muted", null, false],
        ["A5", "Xong", "ok", 0.3, false],
      ]
    );
  });

  test("2. describeAgentRun xử lý biên làm tròn durationMs, attempts sai kiểu và không rò trường error thô ra view-model", () => {
    const result = describeAgentRun({
      degraded: 1,
      steps: [
        { agentId: "A1", status: "ok", durationMs: 1549, attempts: 1.9, error: "Chi tiết lỗi nội bộ 1" },
        { agentId: "A2", status: "ok", durationMs: 1550, attempts: NaN, error: "Chi tiết lỗi nội bộ 2" },
        { agentId: "A3", status: "error", durationMs: -10, attempts: "2", error: "Stack trace nhạy cảm" },
        { agentId: "A4", status: "timeout", durationMs: Number.POSITIVE_INFINITY, attempts: null },
        { agentId: "A5", status: "skipped", durationMs: 1800, attempts: 3 },
      ],
    });

    assert.equal(result.degraded, true);
    assert.equal(result.summary, "Một số nguồn không được xử lý; hãy kiểm tra kỹ bản nháp.");
    assert.deepEqual(result.steps.map((s) => s.seconds), [1.5, 1.6, null, null, null]);
    assert.deepEqual(result.steps.map((s) => s.retried), [true, false, false, false, true]);

    for (const step of result.steps) {
      assert.deepEqual(Object.keys(step).sort(), ["id", "label", "retried", "seconds", "statusLabel", "tone"]);
      assert.equal("error" in step, false);
    }
  });

  test("3. sanitizeAgentRun trong use-merge-draft.js chỉ đọc đúng 7 trường danh sách trắng, không spread object thô", () => {
    const code = readExecutableCode("hooks/use-merge-draft.js");
    const start = code.indexOf("function sanitizeAgentRun(");
    const end = code.indexOf("export function useMergeDraft(");
    assert.ok(start >= 0 && end > start, "Không tách được thân hàm sanitizeAgentRun");

    const fnBody = code.slice(start, end);
    assert.doesNotMatch(fnBody, /\.\.\.\s*(?:raw|step)\b|Object\.assign\s*\(/);

    const whitelist = new Set(["status", "degraded", "steps", "agentId", "durationMs", "attempts", "error"]);
    const accessedProps = new Set([...fnBody.matchAll(/\b(?:raw|step)\.([A-Za-z0-9_$]+)/g)].map((m) => m[1]));
    assert.deepEqual(accessedProps, whitelist);

    // Giữ agentRun đã lọc kể cả khi API trả lỗi 422/502/504 và xóa sạch khi abortMerge
    assert.match(code, /if\s*\(\s*!response\.ok\s*\)\s*\{[\s\S]*?if\s*\(\s*safeAgentRun\s*\)\s*setAgentRun\(safeAgentRun\)/);
    assert.match(code, /const\s+abortMerge\s*=\s*useCallback\(\(\)\s*=>\s*\{[\s\S]*?setAgentRun\(null\)/);
  });

  test("4. MergePanel ẩn AgentRunSteps khi cờ tắt và DoctorWorkspace hủy luồng đối diện trước khi chạy gộp mới", () => {
    const mergePanelCode = readExecutableCode("components/doctor/merge-panel.js");
    assert.match(mergePanelCode, /\{agentChainEnabled\s*&&\s*agentRun\s*\?\s*<AgentRunSteps\s+agentRun=\{agentRun\}\s*\/>\s*:\s*null\}/);
    assert.match(mergePanelCode, /readOnly=\{isLocked\s*\|\|\s*isBusyMerging\}/);

    const workspaceCode = readExecutableCode("components/doctor/doctor-workspace.js");
    assert.match(workspaceCode, /function\s+runMergeWithHook\(targetHook,\s*otherHook[^)]*\)[\s\S]*?otherHook\.abortMerge\(\)/);
    assert.match(workspaceCode, /if\s*\(\s*mergeDraft\.isMerging\s*\)\s*mergeDraft\.abortMerge\(\)/);
    assert.match(workspaceCode, /if\s*\(\s*agentChain\.isMerging\s*\)\s*agentChain\.abortMerge\(\)/);
  });
});
