// Kiểm thử tự động cho giám sát chuỗi agent (/admin): hàm tổng hợp thuần và tầng nghiệp vụ 401/403/503/200.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { summarizeAgentMonitor } from "../lib/admin/agent-monitor.js";
import { getAgentMonitorForUser } from "../lib/admin/agent-monitor-service.js";

const ADMIN = { id: "user_admin_demo", email: "admin@demo.local", role: "admin" };
const DOCTOR = { id: "user_bacsi1_demo", email: "bacsi1@demo.local", role: "doctor" };

describe("summarizeAgentMonitor", () => {
  test("xử lý an toàn đầu vào rỗng, null hoặc sai kiểu và trả đủ 5 agent A1..A5", () => {
    for (const bad of [undefined, null, {}, { runs: "x", steps: 123 }, { runs: [null, 1], steps: [null] }]) {
      const out = summarizeAgentMonitor(bad);
      assert.deepEqual(out.totals, {
        runs: 0,
        done: 0,
        failed: 0,
        blocked: 0,
        timeout: 0,
        degraded: 0,
        avgTotalMs: 0,
      });
      assert.equal(out.perAgent.length, 5);
      assert.deepEqual(
        out.perAgent.map((a) => [a.agentId, a.label]),
        [
          ["A1", "Làm sạch lời khám"],
          ["A2", "Đọc phiếu xét nghiệm"],
          ["A3", "Đọc chữ viết tay"],
          ["A4", "Gộp bản nháp"],
          ["A5", "Soát an toàn"],
        ]
      );
      assert.deepEqual(out.recent, []);
    }
  });

  test("tính đúng totals, perAgent (lỗi %, TB, tối đa, thử lại) và bỏ qua trạng thái lạ", () => {
    const out = summarizeAgentMonitor({
      runs: [
        { id: "r1", caseRef: "CA-101", status: "done", degraded: false, totalMs: 1200, errorCode: "", startedAt: "2026-12-20T08:00:00Z", userId: "u1" },
        { id: "r2", caseRef: "CA-102", status: "failed", degraded: true, totalMs: 2400, errorCode: "LLM_502", startedAt: "2026-12-20T09:00:00Z", email: "bs@x.vn" },
        { id: "r3", caseRef: "Nguyen Van A", status: "timeout", degraded: false, totalMs: 3000, errorCode: "free text error!", startedAt: "bad-date" },
        { id: "r4", caseRef: "CA-104", status: "blocked", degraded: false, totalMs: 600, errorCode: "SAFETY_BLOCK", startedAt: "2026-12-20T07:00:00Z" },
        { id: "r5", caseRef: "CA-105", status: "weird_status", degraded: true, totalMs: 9999, startedAt: "2026-12-20T10:00:00Z" },
      ],
      steps: [
        { runId: "r1", stepName: "A1", status: "ok", attempts: 1, durationMs: 300 },
        { runId: "r2", stepName: "A1", status: "failed", attempts: 3, durationMs: 600 },
        { runId: "r3", stepName: "A1", status: "timeout", attempts: 2, durationMs: 900 },
        { runId: "r4", stepName: "A1", status: "skipped", attempts: 0, durationMs: 0 },
        { runId: "r1", stepName: "A2", status: "skipped", attempts: 0, durationMs: 0 },
        { runId: "r1", stepName: "A9", status: "ok", attempts: 1, durationMs: 100 },
        { runId: "r1", stepName: "A3", status: "unknown", attempts: 2, durationMs: 200 },
      ],
    });

    assert.deepEqual(out.totals, {
      runs: 4,
      done: 1,
      failed: 1,
      blocked: 1,
      timeout: 1,
      degraded: 1,
      avgTotalMs: 1800,
    });

    const a1 = out.perAgent[0];
    assert.deepEqual(a1, {
      agentId: "A1",
      label: "Làm sạch lời khám",
      runs: 4,
      ok: 1,
      failed: 1,
      blocked: 0,
      timeout: 1,
      skipped: 1,
      errorRatePercent: 66.7,
      avgMs: 600,
      maxMs: 900,
      retries: 3,
    });

    const a2 = out.perAgent[1];
    assert.equal(a2.skipped, 1);
    assert.equal(a2.errorRatePercent, 0);
    assert.equal(a2.avgMs, 0);

    // recent lọc trắng trường, sắp mới nhất trước, làm sạch caseRef và errorCode
    assert.equal(out.recent.length, 4);
    assert.equal(out.recent[0].id, "r2");
    assert.deepEqual(Object.keys(out.recent[0]).sort(), [
      "caseRef",
      "degraded",
      "errorCode",
      "id",
      "startedAt",
      "status",
      "totalMs",
    ]);
    const r3 = out.recent.find((r) => r.id === "r3");
    assert.equal(r3.caseRef, "-");
    assert.equal(r3.errorCode, "");
    assert.equal(r3.startedAt, null);
  });

  test("giới hạn recent tối đa 20 lần chạy mới nhất", () => {
    const runs = Array.from({ length: 25 }, (_, i) => ({
      id: `run_${i}`,
      caseRef: `CA-${i + 1}`,
      status: "done",
      degraded: false,
      totalMs: 500,
      errorCode: "",
      startedAt: new Date(Date.UTC(2026, 11, 1, 0, i, 0)).toISOString(),
    }));
    const out = summarizeAgentMonitor({ runs, steps: [] });
    assert.equal(out.totals.runs, 25);
    assert.equal(out.recent.length, 20);
    assert.equal(out.recent[0].id, "run_24");
  });
});

describe("getAgentMonitorForUser", () => {
  test("chặn 401 và 403 trước khi gọi truy vấn DB", async () => {
    let called = 0;
    const deps = {
      queryAgentMonitorRows: async () => {
        called += 1;
        return { runs: [], steps: [] };
      },
    };
    assert.equal((await getAgentMonitorForUser({ actor: null, deps })).status, 401);
    assert.equal((await getAgentMonitorForUser({ actor: DOCTOR, deps })).status, 403);
    assert.equal(called, 0);
  });

  test("trả 503 với thông điệp cố định khi DB lỗi", async () => {
    const res = await getAgentMonitorForUser({
      actor: ADMIN,
      deps: {
        queryAgentMonitorRows: async () => {
          throw new Error("ECONNREFUSED");
        },
      },
    });
    assert.equal(res.status, 503);
    assert.equal(res.body.error, "Không thể tải dữ liệu giám sát chuỗi agent.");
  });

  test("trả 200 với kết quả tổng hợp khi admin hợp lệ", async () => {
    const res = await getAgentMonitorForUser({
      actor: ADMIN,
      deps: {
        queryAgentMonitorRows: async () => ({
          runs: [{ id: "r1", caseRef: "CA-1", status: "done", degraded: false, totalMs: 800, errorCode: "", startedAt: new Date("2026-12-20T08:00:00Z") }],
          steps: [{ runId: "r1", stepName: "A1", status: "ok", attempts: 1, durationMs: 250 }],
        }),
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.totals.runs, 1);
    assert.equal(res.body.perAgent[0].avgMs, 250);
  });

  test("kiểm tra tĩnh: mọi tệp giám sát agent < 200 dòng, không chọn userId, không console/process.env ở client", () => {
    const files = [
      "lib/admin/agent-monitor.js",
      "lib/admin/agent-monitor-queries.js",
      "lib/admin/agent-monitor-service.js",
      "app/api/admin/agent-monitor/route.js",
      "components/admin/agent-monitor-panel.js",
      "components/admin/admin-shell.js",
      "components/admin/admin-workspace.js",
    ];
    for (const rel of files) {
      const content = fs.readFileSync(path.resolve(rel), "utf8");
      const lines = content.split(/\r?\n/).length;
      assert.ok(lines < 200, `${rel} vượt 200 dòng (${lines})`);
    }
    const querySrc = fs.readFileSync(path.resolve("lib/admin/agent-monitor-queries.js"), "utf8");
    assert.equal(querySrc.includes("agentRun.userId"), false);
    const panelSrc = fs.readFileSync(path.resolve("components/admin/agent-monitor-panel.js"), "utf8");
    assert.equal(panelSrc.includes("console."), false);
    assert.equal(panelSrc.includes("process.env"), false);
  });
});
