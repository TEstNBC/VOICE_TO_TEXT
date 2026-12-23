// Lọc metadata agentRun trước khi trả về client (danh sách trắng), gồm cả cảnh báo đối chiếu ảnh.
// compareWarnings chỉ đi trong phản hồi HTTP, không bao giờ đưa vào run-recorder.

const ERROR_CODE_RE = /^[A-Za-z0-9_.-]{1,60}$/;
const COMPARE_AGENT_IDS = ["A2", "A3"];

// Chỉ giữ chuỗi, mỗi mục tối đa 200 ký tự, tối đa 20 mục
export function sanitizeCompareWarnings(value) {
  return value
    .filter((item) => typeof item === "string" && item)
    .slice(0, 20)
    .map((item) => item.slice(0, 200));
}

function toNonNegativeInt(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.trunc(value) : 0;
}

// Loại bỏ mọi chuỗi lỗi tự do; compareWarnings = { A2?: [...], A3?: [...] } do reread-runner thu thập
export function sanitizeAgentRunForResponse(result, compareWarnings = {}) {
  const rawSteps = Array.isArray(result?.steps) ? result.steps : [];
  const steps = [];

  for (const step of rawSteps) {
    if (!step || typeof step !== "object") continue;
    const safeStep = {
      agentId: typeof step.agentId === "string" ? step.agentId : "",
      status: typeof step.status === "string" ? step.status : "error",
      durationMs: toNonNegativeInt(step.durationMs),
      attempts: toNonNegativeInt(step.attempts),
    };
    if (typeof step.error === "string" && ERROR_CODE_RE.test(step.error)) {
      safeStep.error = step.error;
    }
    if (COMPARE_AGENT_IDS.includes(safeStep.agentId)) {
      const warnings = compareWarnings[safeStep.agentId];
      if (Array.isArray(warnings)) safeStep.compareWarnings = sanitizeCompareWarnings(warnings);
    }
    steps.push(safeStep);
  }

  const agentRun = {
    status: typeof result?.status === "string" ? result.status : "error",
    degraded: Boolean(result?.degraded),
    steps,
  };

  // Chỉ giữ mã lý do A5 dạng chuỗi mã ngắn (tối đa 10); không bao giờ kèm nội dung nháp
  if (result?.status === "blocked" && Array.isArray(result.issueCodes)) {
    agentRun.issueCodes = result.issueCodes
      .filter((code) => typeof code === "string" && ERROR_CODE_RE.test(code))
      .slice(0, 10);
  }
  return agentRun;
}
