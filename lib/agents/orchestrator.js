// Bộ điều phối (orchestrator) chạy chuỗi agent A1 -> (A2 || A3) -> A4 -> A5.
// Áp dụng trần tổng thời gian, timeout từng bước, retry 1 lần cho lỗi tạm thời,
// kiểm tra hợp đồng vào/ra và không lưu/log nội dung khám trong kết quả bước.

import {
  AGENT_CONTRACTS,
  GLOBAL_RUN_BUDGET_MS,
  validateAgentInput,
  validateAgentOutput,
} from "./contracts.js";
import { MOCK_AGENTS } from "./mock-agents.js";

const MAX_RETRIES = 1;

function createTaggedError(code) {
  const err = new Error(code);
  err.code = code;
  return err;
}

// Chỉ retry khi lỗi tạm thời: HTTP 429, 5xx, lỗi mạng (NETWORK) hoặc timeout của riêng bước
function isRetryableError(err) {
  if (!err) return false;
  // NETWORK: lỗi mạng thoáng qua do agent gắn (ví dụ fetch ném TypeError) cũng được thử lại 1 lần
  if (err.code === "STEP_TIMEOUT" || err.code === "NETWORK" || err.name === "TimeoutError") return true;
  const status = err.status ?? err.statusCode;
  return status === 429 || (typeof status === "number" && status >= 500 && status < 600);
}

// Chạy một lần gọi agent kèm timeout riêng và lắng nghe hủy tổng (AbortController)
async function invokeWithTimeout(agentFn, agentInput, timeoutMs, globalSignal) {
  if (globalSignal.aborted) throw createTaggedError("GLOBAL_TIMEOUT");

  const stepController = new AbortController();
  const onGlobalAbort = () => stepController.abort(createTaggedError("GLOBAL_TIMEOUT"));
  globalSignal.addEventListener("abort", onGlobalAbort, { once: true });

  const stepTimer = setTimeout(() => {
    stepController.abort(createTaggedError("STEP_TIMEOUT"));
  }, timeoutMs);

  const abortPromise = new Promise((_, reject) => {
    stepController.signal.addEventListener(
      "abort",
      () => reject(stepController.signal.reason ?? createTaggedError("STEP_TIMEOUT")),
      { once: true }
    );
  });

  try {
    return await Promise.race([
      Promise.resolve().then(() => agentFn(agentInput, { signal: stepController.signal })),
      abortPromise,
    ]);
  } finally {
    clearTimeout(stepTimer);
    globalSignal.removeEventListener("abort", onGlobalAbort);
  }
}

// Thực thi 1 bước agent: kiểm tra input -> gọi (retry tối đa 1 lần) -> kiểm tra output
async function executeStep({ agentId, agentFn, agentInput, globalSignal }) {
  const startedAt = Date.now();
  const contract = AGENT_CONTRACTS[agentId];
  const finish = (ok, status, attempts, extra = {}) => ({
    ok,
    globalTimeout: Boolean(extra.globalTimeout),
    output: extra.output,
    step: {
      agentId,
      status,
      durationMs: Date.now() - startedAt,
      attempts,
      ...(extra.error ? { error: extra.error } : {}),
    },
  });

  // Lỗi kiểm tra chỉ ghi tên trường từ contracts.js, không ghi giá trị
  const inputCheck = validateAgentInput(agentId, agentInput);
  if (!inputCheck.ok) return finish(false, "error", 0, { error: inputCheck.error });
  if (typeof agentFn !== "function" || !contract) {
    return finish(false, "error", 0, { error: "AGENT_UNAVAILABLE" });
  }

  let attempts = 0;
  let lastError = null;

  for (let attempt = 1; attempt <= MAX_RETRIES + 1; attempt += 1) {
    if (globalSignal.aborted) return finish(false, "timeout", attempts, { globalTimeout: true });
    attempts = attempt;
    try {
      const output = await invokeWithTimeout(agentFn, agentInput, contract.timeoutMs, globalSignal);
      const outputCheck = validateAgentOutput(agentId, output);
      // Không retry khi sai hợp đồng đầu ra
      if (!outputCheck.ok) return finish(false, "error", attempts, { error: outputCheck.error });
      return finish(true, "ok", attempts, { output });
    } catch (err) {
      lastError = err;
      if (globalSignal.aborted || err?.code === "GLOBAL_TIMEOUT") {
        return finish(false, "timeout", attempts, { globalTimeout: true });
      }
      if (attempt <= MAX_RETRIES && isRetryableError(err)) continue;
      break;
    }
  }

  const isStepTimeout = lastError?.code === "STEP_TIMEOUT" || lastError?.name === "TimeoutError";
  return finish(false, isStepTimeout ? "timeout" : "error", attempts, {
    error: isStepTimeout ? "STEP_TIMEOUT" : "AGENT_ERROR",
  });
}

// Chạy toàn bộ chuỗi A1 -> (A2, A3 song song) -> A4 -> A5
export async function runAgentChain({
  caseCode = "CA-001",
  input = {},
  agents = MOCK_AGENTS,
  budgetMs = GLOBAL_RUN_BUDGET_MS,
} = {}) {
  // Chỉ dùng MOCK_AGENTS khi KHÔNG truyền agents. Nếu có truyền mà thiếu agent nào thì để ra AGENT_UNAVAILABLE,
  // tránh việc quên khai báo agent thật rồi lặng lẽ đưa dữ liệu giả vào bản nháp.
  const resolvedAgents = agents ?? MOCK_AGENTS;
  const steps = [];

  // Trần tổng thời gian cho cả lần chạy dùng AbortController
  const globalController = new AbortController();
  const globalTimer = setTimeout(() => {
    globalController.abort(createTaggedError("GLOBAL_TIMEOUT"));
  }, budgetMs);

  const run = (agentId, agentInput) =>
    executeStep({
      agentId,
      agentFn: resolvedAgents[agentId],
      agentInput,
      globalSignal: globalController.signal,
    });

  try {
    // Bước 1: A1 làm sạch lời khám
    const a1 = await run("A1", { caseRef: caseCode, speechText: input?.speechText ?? "" });
    steps.push(a1.step);
    if (a1.globalTimeout || globalController.signal.aborted) return { status: "timeout", steps };
    if (!a1.ok) return { status: "error", steps };

    // Bước 2: A2 và A3 chạy song song bằng Promise.all
    const [a2, a3] = await Promise.all([
      run("A2", { caseRef: caseCode, labText: input?.labText ?? "" }),
      run("A3", { caseRef: caseCode, imageRef: input?.imageRef ?? "" }),
    ]);
    steps.push(a2.step, a3.step);
    if (a2.globalTimeout || a3.globalTimeout || globalController.signal.aborted) {
      return { status: "timeout", steps };
    }

    // Nếu A2 hoặc A3 lỗi cục bộ, A4 vẫn chạy với nguồn thay thế rỗng
    const labItems = a2.ok
      ? a2.output.labItems.map(({ name, value }) => ({ name, value }))
      : [];
    const handwritingText = a3.ok ? a3.output.handwritingText : "";

    // Bước 3: A4 gộp bản nháp
    const a4 = await run("A4", {
      caseRef: caseCode,
      points: a1.output.points,
      labItems,
      handwritingText,
    });
    steps.push(a4.step);
    if (a4.globalTimeout || globalController.signal.aborted) return { status: "timeout", steps };
    if (!a4.ok) return { status: "error", steps };

    // Bước 4: A5 soát an toàn luôn chạy cuối
    const a5 = await run("A5", { caseRef: caseCode, draft: a4.output.draft });
    if (a5.ok && !a5.output.passed) {
      steps.push({ ...a5.step, status: "blocked" });
      // Chỉ chuyển mã lỗi ngắn của A5 (không kèm nội dung nháp) để giao diện giải thích lý do chặn
      const issueCodes = Array.isArray(a5.output.issueCodes)
        ? a5.output.issueCodes.filter((code) => typeof code === "string")
        : [];
      return { status: "blocked", steps, issueCodes };
    }
    steps.push(a5.step);
    if (a5.globalTimeout || globalController.signal.aborted) return { status: "timeout", steps };
    if (!a5.ok) return { status: "error", steps };

    // degraded=true khi A2 hoặc A3 lỗi nhưng A4 vẫn gộp bằng nguồn rỗng: bản nháp thiếu nguồn, người gọi phải báo cho bác sĩ
    const degraded = !a2.ok || !a3.ok;
    return { status: "ok", degraded, steps, draft: a4.output.draft };
  } finally {
    clearTimeout(globalTimer);
  }
}
