// Truy vấn dữ liệu giám sát chuỗi agent từ PostgreSQL (Drizzle ORM).
// Chỉ chọn cột metadata vận hành tường minh; tuyệt đối không chọn userId hay nội dung khám.

import { desc, inArray } from "drizzle-orm";
import { db } from "../db/index.js";
import { agentRun, agentStep } from "../db/schema.js";

const MAX_MONITOR_RUNS = 200;

// Lấy tối đa 200 lần chạy gần nhất và toàn bộ bước A1..A5 tương ứng
export async function queryAgentMonitorRows() {
  const runs = await db
    .select({
      id: agentRun.id,
      caseRef: agentRun.caseRef,
      status: agentRun.status,
      degraded: agentRun.degraded,
      totalMs: agentRun.totalMs,
      errorCode: agentRun.errorCode,
      startedAt: agentRun.startedAt,
    })
    .from(agentRun)
    .orderBy(desc(agentRun.startedAt))
    .limit(MAX_MONITOR_RUNS);

  if (runs.length === 0) {
    return { runs: [], steps: [] };
  }

  const runIds = runs.map((row) => row.id);
  const steps = await db
    .select({
      runId: agentStep.runId,
      stepName: agentStep.stepName,
      status: agentStep.status,
      attempts: agentStep.attempts,
      durationMs: agentStep.durationMs,
    })
    .from(agentStep)
    .where(inArray(agentStep.runId, runIds));

  return { runs, steps };
}
