// Tổng hợp số liệu giám sát chuỗi agent (hàm thuần, không import DB).
// Chỉ xử lý metadata vận hành: tuyệt đối không giữ userId, email hay nội dung khám.

const AGENT_DEFINITIONS = [
  { agentId: "A1", label: "Làm sạch lời khám" },
  { agentId: "A2", label: "Đọc phiếu xét nghiệm" },
  { agentId: "A3", label: "Đọc chữ viết tay" },
  { agentId: "A4", label: "Gộp bản nháp" },
  { agentId: "A5", label: "Soát an toàn" },
];

const VALID_RUN_STATUSES = new Set(["done", "failed", "blocked", "timeout"]);
const VALID_STEP_STATUSES = new Set(["ok", "failed", "blocked", "timeout", "skipped"]);
const CASE_REF_PATTERN = /^CA-\d{1,6}$/;
const ERROR_CODE_PATTERN = /^[A-Za-z0-9_.-]{1,60}$/;
const MAX_RECENT_RUNS = 20;

// Chuyển giá trị số thành số nguyên không âm an toàn
function toNonNegInt(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num);
}

// Chuẩn hóa thời điểm sang chuỗi ISO hoặc null nếu không hợp lệ
function toIsoOrNull(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  if (typeof value === "string" && value.trim() !== "") {
    const ms = Date.parse(value);
    if (Number.isFinite(ms)) return new Date(ms).toISOString();
  }
  return null;
}

// Lọc trắng mã ca theo định dạng chuẩn CA-1..CA-999999
function sanitizeCaseRef(value) {
  return typeof value === "string" && CASE_REF_PATTERN.test(value) ? value : "-";
}

// Lọc trắng mã lỗi kỹ thuật ngắn, loại bỏ chuỗi lỗi tự do
function sanitizeErrorCode(value) {
  return typeof value === "string" && ERROR_CODE_PATTERN.test(value) ? value : "";
}

// Tạo danh sách khung thống kê rỗng cho đủ 5 agent A1..A5
function createAgentBuckets() {
  const map = new Map();
  for (const def of AGENT_DEFINITIONS) {
    map.set(def.agentId, {
      agentId: def.agentId,
      label: def.label,
      runs: 0,
      ok: 0,
      failed: 0,
      blocked: 0,
      timeout: 0,
      skipped: 0,
      retries: 0,
      executedCount: 0,
      durationSum: 0,
      maxMs: 0,
    });
  }
  return map;
}

// Tổng hợp thống kê toàn chuỗi, từng agent A1..A5 và 20 lần chạy gần nhất
export function summarizeAgentMonitor(input) {
  const rawRuns = Array.isArray(input?.runs) ? input.runs : [];
  const rawSteps = Array.isArray(input?.steps) ? input.steps : [];

  const totals = {
    runs: 0,
    done: 0,
    failed: 0,
    blocked: 0,
    timeout: 0,
    degraded: 0,
    avgTotalMs: 0,
  };

  let totalMsSum = 0;
  const validRuns = [];

  for (const row of rawRuns) {
    if (!row || typeof row !== "object") continue;
    const status = typeof row.status === "string" ? row.status : "";
    if (!VALID_RUN_STATUSES.has(status)) continue;

    const totalMs = toNonNegInt(row.totalMs);
    const degraded = row.degraded === true;
    const startedAt = toIsoOrNull(row.startedAt);

    totals.runs += 1;
    totals[status] += 1;
    if (degraded) totals.degraded += 1;
    totalMsSum += totalMs;

    validRuns.push({
      sortMs: startedAt ? Date.parse(startedAt) : -1,
      item: {
        id: typeof row.id === "string" ? row.id : String(row.id ?? ""),
        caseRef: sanitizeCaseRef(row.caseRef),
        status,
        degraded,
        totalMs,
        errorCode: sanitizeErrorCode(row.errorCode),
        startedAt,
      },
    });
  }

  totals.avgTotalMs = totals.runs > 0 ? Math.round(totalMsSum / totals.runs) : 0;

  const buckets = createAgentBuckets();
  // Chỉ tính bước thuộc lần chạy hợp lệ (bỏ bước mồ côi hoặc của lần chạy có trạng thái lạ)
  const validRunIds = new Set(validRuns.map((entry) => entry.item.id));
  for (const step of rawSteps) {
    if (!step || typeof step !== "object") continue;
    if (!validRunIds.has(String(step.runId ?? ""))) continue;
    const agentId = typeof step.stepName === "string" ? step.stepName : "";
    const status = typeof step.status === "string" ? step.status : "";
    const bucket = buckets.get(agentId);
    if (!bucket || !VALID_STEP_STATUSES.has(status)) continue;

    bucket.runs += 1;
    bucket[status] += 1;

    const attempts = toNonNegInt(step.attempts);
    if (attempts > 1) bucket.retries += attempts - 1;

    if (status !== "skipped") {
      const durationMs = toNonNegInt(step.durationMs);
      bucket.executedCount += 1;
      bucket.durationSum += durationMs;
      if (durationMs > bucket.maxMs) bucket.maxMs = durationMs;
    }
  }

  const perAgent = AGENT_DEFINITIONS.map((def) => {
    const b = buckets.get(def.agentId);
    const executed = b.executedCount;
    const errorRatePercent =
      executed > 0 ? Math.round(((b.failed + b.timeout) / executed) * 1000) / 10 : 0;
    const avgMs = executed > 0 ? Math.round(b.durationSum / executed) : 0;

    return {
      agentId: b.agentId,
      label: b.label,
      runs: b.runs,
      ok: b.ok,
      failed: b.failed,
      blocked: b.blocked,
      timeout: b.timeout,
      skipped: b.skipped,
      errorRatePercent,
      avgMs,
      maxMs: b.maxMs,
      retries: b.retries,
    };
  });

  // Sắp xếp giảm dần theo thời điểm bắt đầu và chỉ lấy tối đa 20 lần chạy mới nhất
  const recent = validRuns
    .sort((a, b) => b.sortMs - a.sortMs)
    .slice(0, MAX_RECENT_RUNS)
    .map((entry) => entry.item);

  return { totals, perAgent, recent };
}
