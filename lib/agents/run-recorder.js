// Bộ chuyển đổi và ghi metadata vận hành cho chuỗi agent (agent_run, agent_step).
// Tuyệt đối không import lib/db/index.js để unit test không mở kết nối DB thật.
// Chỉ giữ các trường thuộc danh sách trắng; không bao giờ ghi văn bản khám, bản nháp hay thông báo lỗi tự do.

import { randomUUID } from "node:crypto";
import { agentRun, agentStep } from "../db/schema.js";
import { AGENT_IDS } from "./contracts.js";

const CASE_REF_RE = /^[A-Za-z0-9_-]{1,64}$/;
const ERROR_CODE_RE = /^[A-Za-z0-9_.-]{1,60}$/;
const MODEL_ID_RE = /^[A-Za-z0-9_.:/-]{1,80}$/;
const PROMPT_VERSION_RE = /^[A-Za-z0-9_.:-]{1,64}$/;

function toValidDate(value, getFallback) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }
  if (value !== undefined && value !== null) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return getFallback();
}

function toNonNegativeInt(value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.trunc(value);
}

// Chỉ nhận mã lỗi ngắn khớp mẫu chuẩn; mọi chuỗi lỗi tự do đều đổi thành INVALID_ERROR để tránh lộ dữ liệu
function sanitizeErrorCode(value) {
  if (value === undefined || value === null || value === "") {
    return "";
  }
  if (typeof value === "string" && ERROR_CODE_RE.test(value)) {
    return value;
  }
  return "INVALID_ERROR";
}

function sanitizeSafeToken(value, regex) {
  if (typeof value === "string" && regex.test(value)) {
    return value;
  }
  return "";
}

function mapRunStatus(status) {
  if (status === "ok") return "done";
  if (status === "blocked") return "blocked";
  return "failed";
}

function mapStepStatus(status) {
  return status === "ok" ? "ok" : "failed";
}

// Hàm thuần: lọc theo danh sách trắng và dựng bản ghi { run, steps } sẵn sàng ghi vào PostgreSQL
export function buildAgentRunRows({
  userId,
  caseRef,
  result,
  startedAt,
  finishedAt,
  createId = randomUUID,
}) {
  if (typeof userId !== "string" || !userId.trim()) {
    throw new Error("Thiếu userId hợp lệ.");
  }
  // Không in giá trị caseRef vào thông báo lỗi
  if (typeof caseRef !== "string" || !CASE_REF_RE.test(caseRef)) {
    throw new Error("Mã ca (caseRef) không hợp lệ.");
  }
  if (!result || typeof result !== "object") {
    throw new Error("Thiếu kết quả chạy agent.");
  }

  const started = toValidDate(startedAt, () => new Date());
  const finished = toValidDate(finishedAt, () => started);
  const totalMs = Math.max(0, finished.getTime() - started.getTime());

  const runId = String(createId());
  const runStatus = mapRunStatus(result.status);

  // Gom các bước đầu vào theo agentId hợp lệ để tra cứu nhanh
  const stepByAgent = new Map();
  if (Array.isArray(result.steps)) {
    for (const item of result.steps) {
      if (item && typeof item === "object" && typeof item.agentId === "string") {
        stepByAgent.set(item.agentId, item);
      }
    }
  }

  let firstStepErrorCode = "";
  const steps = AGENT_IDS.map((agentId) => {
    const raw = stepByAgent.get(agentId);
    if (!raw) {
      return {
        id: String(createId()),
        runId,
        stepName: agentId,
        status: "skipped",
        modelId: "",
        promptVersion: "",
        attempts: 0,
        durationMs: 0,
        inputTokens: 0,
        outputTokens: 0,
        errorCode: "",
      };
    }

    const rawError = raw.errorCode !== undefined ? raw.errorCode : raw.error;
    const errorCode = sanitizeErrorCode(rawError);
    if (!firstStepErrorCode && errorCode) {
      firstStepErrorCode = errorCode;
    }

    return {
      id: String(createId()),
      runId,
      stepName: agentId,
      status: mapStepStatus(raw.status),
      modelId: sanitizeSafeToken(raw.modelId, MODEL_ID_RE),
      promptVersion: sanitizeSafeToken(raw.promptVersion, PROMPT_VERSION_RE),
      attempts: toNonNegativeInt(raw.attempts),
      durationMs: toNonNegativeInt(raw.durationMs),
      inputTokens: toNonNegativeInt(raw.inputTokens),
      outputTokens: toNonNegativeInt(raw.outputTokens),
      errorCode,
    };
  });

  const rawRunError = result.errorCode !== undefined ? result.errorCode : result.error;
  let runErrorCode = sanitizeErrorCode(rawRunError);
  if (!runErrorCode && runStatus !== "done") {
    runErrorCode = firstStepErrorCode;
  }

  const run = {
    id: runId,
    userId: userId.trim(),
    caseRef,
    status: runStatus,
    degraded: Boolean(result.degraded),
    totalMs,
    errorCode: runErrorCode,
    startedAt: started,
    finishedAt: finished,
  };

  return { run, steps };
}

// Ghi run và toàn bộ steps trong cùng một transaction; nuốt lỗi DB và trả false (không kèm thông báo lỗi)
export async function saveAgentRun(db, rows) {
  if (!db || typeof db.transaction !== "function" || !rows || !rows.run) {
    return false;
  }

  try {
    await db.transaction(async (tx) => {
      await tx.insert(agentRun).values(rows.run);
      if (Array.isArray(rows.steps) && rows.steps.length > 0) {
        await tx.insert(agentStep).values(rows.steps);
      }
    });
    return true;
  } catch {
    // Nuốt lỗi DB và không ghi log (luật dự án cấm log trong lib); nơi gọi tự quyết định khi nhận false
    return false;
  }
}
