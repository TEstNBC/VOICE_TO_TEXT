// Kiểm thử biên và kiểm tra tĩnh cho tính năng giám sát chuỗi agent (/admin).
// Bổ sung các ca chưa phủ trong test/agent-monitor.test.js, chỉ dùng dữ liệu giả.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { summarizeAgentMonitor } from "../lib/admin/agent-monitor.js";
import { getAgentMonitorForUser } from "../lib/admin/agent-monitor-service.js";

const ADMIN = { id: "user_admin_demo", email: "admin@demo.local", role: "admin" };

function readText(relPath) {
  return fs.readFileSync(path.resolve(relPath), "utf8");
}

function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
}

describe("summarizeAgentMonitor - các ca biên", () => {
  test("xử lý agent toàn skipped, step blocked và attempts 0/âm/NaN hoặc durationMs âm", () => {
    const out = summarizeAgentMonitor({
      runs: [{ id: "r1", caseRef: "CA-10", status: "blocked", degraded: false, totalMs: -50, startedAt: "2026-12-20T08:00:00Z" }],
      steps: [
        { runId: "r1", stepName: "A1", status: "skipped", attempts: 0, durationMs: 120 },
        { runId: "r1", stepName: "A1", status: "skipped", attempts: -2, durationMs: -40 },
        { runId: "r1", stepName: "A1", status: "skipped", attempts: Number.NaN, durationMs: Number.NaN },
        { runId: "r1", stepName: "A2", status: "blocked", attempts: 0, durationMs: -25 },
        { runId: "r1", stepName: "A2", status: "failed", attempts: -3, durationMs: -10 },
        { runId: "r1", stepName: "A2", status: "ok", attempts: Number.NaN, durationMs: 150 },
      ],
    });

    assert.equal(out.totals.avgTotalMs, 0);
    assert.deepEqual(out.perAgent[0], { agentId: "A1", label: "Làm sạch lời khám", runs: 3, ok: 0, failed: 0, blocked: 0, timeout: 0, skipped: 3, errorRatePercent: 0, avgMs: 0, maxMs: 0, retries: 0 });
    assert.deepEqual(out.perAgent[1], { agentId: "A2", label: "Đọc phiếu xét nghiệm", runs: 3, ok: 1, failed: 1, blocked: 1, timeout: 0, skipped: 0, errorRatePercent: 33.3, avgMs: 50, maxMs: 150, retries: 0 });
  });

  test("recent tối đa 20 dòng mới nhất trước, chuẩn hóa caseRef/errorCode/startedAt và không lọt userId/email", () => {
    const injectedUserId = "user_secret_id_999";
    const injectedEmail = "secret_doctor@demo.local";
    const runs = Array.from({ length: 23 }, (_, idx) => ({
      id: `r_${idx}`, caseRef: `CA-${100 + idx}`, status: "done", degraded: false,
      totalMs: 400 + idx, errorCode: "STEP_OK",
      startedAt: new Date(Date.UTC(2026, 11, 20, 0, idx, 0)).toISOString(),
      userId: injectedUserId, email: injectedEmail,
    }));

    runs[22].caseRef = "MA_CA_LA_99";
    runs[22].errorCode = "Lỗi kết nối mô hình tiếng Việt";
    runs[21].caseRef = "ca-sai-dinh-dang";
    runs[21].errorCode = "ERR WITH SPACE";
    runs[20].startedAt = "2026-12-20T07:20:00+07:00";

    const steps = [
      { runId: "r_22", stepName: "A1", status: "ok", attempts: 1, durationMs: 100, userId: injectedUserId, email: injectedEmail },
    ];
    const out = summarizeAgentMonitor({ runs, steps });

    assert.equal(out.recent.length, 20);
    assert.equal(out.recent[0].id, "r_22");
    assert.equal(out.recent[1].id, "r_21");
    assert.equal(out.recent[2].id, "r_20");
    assert.equal(out.recent[19].id, "r_3");
    assert.equal(out.recent[0].caseRef, "-");
    assert.equal(out.recent[0].errorCode, "");
    assert.equal(out.recent[1].caseRef, "-");
    assert.equal(out.recent[1].errorCode, "");
    assert.equal(out.recent[2].startedAt, "2026-12-20T00:20:00.000Z");

    const serialized = JSON.stringify(out);
    assert.equal(serialized.includes("userId"), false);
    assert.equal(serialized.includes("email"), false);
    assert.equal(serialized.includes(injectedUserId), false);
    assert.equal(serialized.includes(injectedEmail), false);
  });

  test("bỏ qua trạng thái lạ ở cả run và step mà không ném lỗi", () => {
    const out = summarizeAgentMonitor({
      runs: [
        { id: "r_bad_1", caseRef: "CA-1", status: "running", totalMs: 500 },
        { id: "r_bad_2", caseRef: "CA-2", status: "", totalMs: 700 },
        { id: "r_bad_3", caseRef: "CA-3", status: null, totalMs: 900 },
      ],
      steps: [
        { runId: "r_bad_1", stepName: "A1", status: "pending", attempts: 3, durationMs: 400 },
        { runId: "r_bad_1", stepName: "A3", status: "retrying", attempts: 2, durationMs: 250 },
        { runId: "r_bad_1", stepName: "A5", status: null, attempts: 2, durationMs: 100 },
      ],
    });

    assert.equal(out.totals.runs, 0);
    assert.deepEqual(out.recent, []);
    for (const agent of out.perAgent) {
      assert.equal(agent.runs, 0);
      assert.equal(agent.retries, 0);
    }
  });
});

describe("getAgentMonitorForUser & kiểm tra tĩnh T29", () => {
  test("lỗi từ deps trả 503 cố định và không làm lọt thông báo lỗi gốc", async () => {
    const rawSecretError = "PG_CONN_SECRET_DETAIL_5432";
    const res = await getAgentMonitorForUser({
      actor: ADMIN,
      deps: {
        queryAgentMonitorRows: async () => {
          throw new Error(rawSecretError);
        },
      },
    });
    assert.equal(res.status, 503);
    assert.equal(res.body.error, "Không thể tải dữ liệu giám sát chuỗi agent.");
    assert.equal(JSON.stringify(res).includes(rawSecretError), false);
  });

  test("tĩnh agent-monitor-queries.js: không chọn userId, có limit 200 và dùng inArray", () => {
    const code = stripComments(readText("lib/admin/agent-monitor-queries.js"));
    assert.equal(code.includes("userId"), false);
    assert.match(code, /MAX_MONITOR_RUNS\s*=\s*200/);
    assert.match(code, /\.limit\(\s*(?:MAX_MONITOR_RUNS|200)\s*\)/);
    assert.match(code, /\binArray\s*\(/);
  });

  test("tĩnh route.js: đúng đường dẫn, dùng getSessionUser và trả Cache-Control: no-store", () => {
    const routePath = "app/api/admin/agent-monitor/route.js";
    assert.equal(fs.existsSync(path.resolve(routePath)), true);
    const code = stripComments(readText(routePath));
    assert.match(code, /\bgetSessionUser\b/);
    assert.match(code, /["']Cache-Control["']\s*:\s*["']no-store["']/);
  });

  test("tĩnh agent-monitor-panel.js: an toàn giao diện 360px, có câu ghi chú token và không hiển thị userId", () => {
    const raw = readText("components/admin/agent-monitor-panel.js");
    const code = stripComments(raw);
    assert.match(code, /\bmin-w-0\b/);
    assert.match(code, /\bbreak-words\b/);
    assert.equal(code.includes("console."), false);
    assert.equal(code.includes("process.env"), false);
    assert.equal(code.includes("dangerouslySetInnerHTML"), false);
    assert.equal(code.includes("Token chưa được ghi nhận"), true);
    assert.equal(code.includes("userId"), false);
  });

  test("tĩnh admin-shell.js, admin-workspace.js và giới hạn < 200 dòng cho mọi file T29", () => {
    const shell = stripComments(readText("components/admin/admin-shell.js"));
    const workspace = stripComments(readText("components/admin/admin-workspace.js"));
    assert.match(shell, /id:\s*["']agents["']/);
    assert.equal(shell.includes("Giám sát agent"), true);
    assert.match(workspace, /activeTab\s*===\s*["']agents["']\s*\?\s*<AgentMonitorPanel\s*\/>/);
    for (const tab of ["accounts", "permissions", "logs"]) {
      assert.match(shell, new RegExp(`id:\\s*["']${tab}["']`));
      assert.match(workspace, new RegExp(`activeTab\\s*===\\s*["']${tab}["']`));
    }

    const t29Files = [
      "lib/admin/agent-monitor.js",
      "lib/admin/agent-monitor-queries.js",
      "lib/admin/agent-monitor-service.js",
      "app/api/admin/agent-monitor/route.js",
      "components/admin/agent-monitor-panel.js",
      "components/admin/admin-shell.js",
      "components/admin/admin-workspace.js",
      "test/agent-monitor.test.js",
    ];
    for (const rel of t29Files) {
      const lineCount = readText(rel).split(/\r?\n/).length;
      assert.ok(lineCount < 200, `${rel} phải dưới 200 dòng (hiện tại: ${lineCount})`);
    }
  });
});
