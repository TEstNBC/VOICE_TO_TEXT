// Kiểm thử bổ sung sau soát cho giám sát chuỗi agent (/admin): bước mồ côi, route 503 và panel.
// Chỉ dùng dữ liệu giả, không kết nối cơ sở dữ liệu.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { summarizeAgentMonitor } from "../lib/admin/agent-monitor.js";

function readText(relPath) {
  return fs.readFileSync(path.resolve(relPath), "utf8");
}

// Loại bỏ comment khối và comment dòng để chỉ kiểm tra mã thực thi
function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
}

// Khẳng định mọi bộ đếm của một agent đều bằng 0
function assertZeroAgentCounters(agent) {
  assert.deepEqual(
    {
      runs: agent.runs,
      ok: agent.ok,
      failed: agent.failed,
      blocked: agent.blocked,
      timeout: agent.timeout,
      skipped: agent.skipped,
      errorRatePercent: agent.errorRatePercent,
      avgMs: agent.avgMs,
      maxMs: agent.maxMs,
      retries: agent.retries,
    },
    {
      runs: 0,
      ok: 0,
      failed: 0,
      blocked: 0,
      timeout: 0,
      skipped: 0,
      errorRatePercent: 0,
      avgMs: 0,
      maxMs: 0,
      retries: 0,
    }
  );
}

describe("summarizeAgentMonitor - lọc bước theo validRunIds", () => {
  test("1. bước có runId không thuộc run nào trong runs không được tính vào perAgent", () => {
    const out = summarizeAgentMonitor({
      runs: [{ id: "r_valid", caseRef: "CA-101", status: "done", totalMs: 500 }],
      steps: [
        { runId: "r_orphan_1", stepName: "A1", status: "ok", attempts: 2, durationMs: 300 },
        { runId: "r_orphan_2", stepName: "A1", status: "failed", attempts: 3, durationMs: 600 },
        { runId: "r_orphan_3", stepName: "A2", status: "timeout", attempts: 2, durationMs: 900 },
        { runId: "r_orphan_4", stepName: "A3", status: "blocked", attempts: 1, durationMs: 200 },
        { runId: "r_orphan_5", stepName: "A4", status: "skipped", attempts: 1, durationMs: 0 },
      ],
    });

    assert.equal(out.totals.runs, 1);
    for (const agent of out.perAgent) {
      assertZeroAgentCounters(agent);
    }
  });

  test("2. bước thuộc run có status lạ bị bỏ khỏi perAgent; bước thuộc run hợp lệ vẫn được tính", () => {
    const out = summarizeAgentMonitor({
      runs: [
        { id: "r_weird", caseRef: "CA-201", status: "weird", totalMs: 900 },
        { id: "r_done", caseRef: "CA-202", status: "done", totalMs: 600 },
      ],
      steps: [
        { runId: "r_weird", stepName: "A1", status: "failed", attempts: 4, durationMs: 800 },
        { runId: "r_weird", stepName: "A2", status: "timeout", attempts: 2, durationMs: 700 },
        { runId: "r_done", stepName: "A1", status: "ok", attempts: 2, durationMs: 250 },
      ],
    });

    assert.equal(out.totals.runs, 1);
    assert.deepEqual(out.perAgent[0], {
      agentId: "A1",
      label: "Làm sạch lời khám",
      runs: 1,
      ok: 1,
      failed: 0,
      blocked: 0,
      timeout: 0,
      skipped: 0,
      errorRatePercent: 0,
      avgMs: 250,
      maxMs: 250,
      retries: 1,
    });
    assertZeroAgentCounters(out.perAgent[1]);
  });

  test("3. bước thiếu runId hoặc runId là số/null không ném lỗi và không được tính", () => {
    let out;
    assert.doesNotThrow(() => {
      out = summarizeAgentMonitor({
        runs: [{ id: "r_ok", caseRef: "CA-301", status: "done", totalMs: 400 }],
        steps: [
          { stepName: "A1", status: "ok", attempts: 1, durationMs: 120 },
          { runId: undefined, stepName: "A1", status: "failed", attempts: 2, durationMs: 240 },
          { runId: 12345, stepName: "A2", status: "timeout", attempts: 3, durationMs: 500 },
          { runId: 0, stepName: "A3", status: "blocked", attempts: 2, durationMs: 150 },
          { runId: null, stepName: "A4", status: "skipped", attempts: 1, durationMs: 0 },
        ],
      });
    });

    for (const agent of out.perAgent) {
      assertZeroAgentCounters(agent);
    }
  });
});

describe("kiểm tra tĩnh route và panel sau soát", () => {
  test("4. tĩnh route.js: try/catch bọc session + service, trả 503 cố định và có no-store ở cả hai nhánh", () => {
    const code = stripComments(readText("app/api/admin/agent-monitor/route.js"));
    const tryStart = code.indexOf("try {");
    const catchStart = code.indexOf("catch", tryStart);

    assert.ok(tryStart >= 0, "route.js phải có khối try {");
    assert.ok(catchStart > tryStart, "route.js phải có khối catch sau try");

    const tryBlock = code.slice(tryStart, catchStart);
    const catchBlock = code.slice(catchStart);

    assert.match(tryBlock, /\bgetSessionUser\s*\(/);
    assert.match(tryBlock, /\bgetAgentMonitorForUser\s*\(/);
    assert.match(tryBlock, /["']Cache-Control["']\s*:\s*["']no-store["']/);

    assert.match(catchBlock, /status:\s*503/);
    assert.equal(catchBlock.includes("Không thể tải dữ liệu giám sát chuỗi agent."), true);
    assert.match(catchBlock, /["']Cache-Control["']\s*:\s*["']no-store["']/);

    const noStoreMatches = code.match(/["']Cache-Control["']\s*:\s*["']no-store["']/g) ?? [];
    assert.ok(noStoreMatches.length >= 2, "Cache-Control: no-store phải xuất hiện ít nhất 2 lần");
  });

  test("5. tĩnh panel: AbortController + cleanup, chú thích 200 lần chạy, khóa Thử lại, xóa data cũ và lọc trắng payload.error", () => {
    const code = stripComments(readText("components/admin/agent-monitor-panel.js"));

    assert.equal(code.includes("new AbortController()"), true);
    assert.match(code, /signal:\s*controller\.signal/);
    assert.match(code, /return\s*\(\s*\)\s*=>\s*\{[^}]*controller\.abort\(\)/);
    assert.equal(code.includes("tối đa 200 lần chạy gần nhất"), true);
    assert.match(code, /<button\b[^>]*\bdisabled=\{loading\}[^>]*>\s*Thử lại\s*<\/button>/);
    assert.match(code, /if\s*\(\s*!res\.ok\s*\)\s*\{[^}]*setData\(null\)/);
    assert.match(
      code,
      /\[401,\s*403,\s*503\]\.includes\(res\.status\)\s*&&\s*typeof\s+payload\?\.error\s*===\s*["']string["']\s*\?\s*payload\.error/
    );
    assert.equal((code.match(/payload\??\.error/g) ?? []).length, 2);
  });

  test("6. tĩnh panel: giữ giới hạn dưới 200 dòng", () => {
    const raw = readText("components/admin/agent-monitor-panel.js");
    const lineCount = raw.split(/\r?\n/).length;
    assert.ok(lineCount < 200, `agent-monitor-panel.js phải dưới 200 dòng (hiện tại: ${lineCount})`);
  });
});
