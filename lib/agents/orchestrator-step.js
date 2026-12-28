// Thực thi một bước agent đơn lẻ trong bộ điều phối: kiểm tra hợp đồng vào/ra,
// áp dụng timeout từng bước, retry 1 lần cho lỗi tạm thời và lắng nghe hủy tổng.

import {
  AGENT_CONTRACTS,
  validateAgentInput,
  validateAgentOutput,
} from "./contracts.js";

const MAX_RETRIES = 1;

export function createTaggedError(code) {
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
export async function executeStep({ agentId, agentFn, agentInput, globalSignal }) {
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
