// Dịch vụ chạy chuỗi agent A1 -> (A2, A3) -> A4 -> A5 cho bác sĩ, trả cùng hình dạng với /api/gop-ho-so.
// Tuyệt đối không import lib/db/index.js để unit test chạy độc lập; route sẽ tiêm hàm recordRun thật.
// Không lưu nội dung khám, không đưa văn bản khám hay chi tiết lỗi nhà cung cấp vào phản hồi.

import { getCaseForUser } from "../cases.js";
import { sanitizeAndValidateMergedBullets } from "../merge/bullet-sanitizer.js";
import { normalizeMergeSourcesPayload } from "../merge/request-validator.js";
import { composeVietYDraft } from "../merge/viet-y-draft-composer.js";
import { checkOcrDoctorAuth } from "../ocr/ocr-service.js";
import { createAgentSet } from "./agent-set.js";
import { buildMockNoticeBullet, createMockAgentSet } from "./agent-set-mock.js";
import { runAgentChain } from "./orchestrator.js";

// Khớp quy tắc mã ca và mã lỗi ngắn của run-recorder.js
const CASE_REF_RE = /^CA-\d{1,6}$/;
const ERROR_CODE_RE = /^[A-Za-z0-9_.-]{1,60}$/;
const EMPTY_BULLETS_ERROR =
  "Không tạo được dòng tóm tắt hợp lệ có gắn nguồn từ dữ liệu hiện tại. Vui lòng kiểm tra lại nội dung nguồn.";

function noopRecordRun() {}

// Kiểm tra cờ bật chuỗi agent thử nghiệm (chỉ bật khi AGENT_CHAIN_ENABLED=true)
export function isAgentChainEnabled(env = process.env) {
  return String(env?.AGENT_CHAIN_ENABLED ?? "").trim().toLowerCase() === "true";
}

// Kiểm tra cờ bật chế độ giả cục bộ cho chuỗi agent (chỉ khi AGENT_CHAIN_MOCK=true và KHÔNG ở môi trường production)
export function isAgentChainMock(env = process.env) {
  if (String(env?.NODE_ENV ?? "").trim().toLowerCase() === "production") return false;
  return String(env?.AGENT_CHAIN_MOCK ?? "").trim().toLowerCase() === "true";
}

function toNonNegativeInt(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.trunc(value) : 0;
}

// Lọc danh sách trắng cho metadata agentRun trả về client; loại bỏ mọi chuỗi lỗi tự do
function sanitizeAgentRunForResponse(result) {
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
    steps.push(safeStep);
  }

  return {
    status: typeof result?.status === "string" ? result.status : "error",
    degraded: Boolean(result?.degraded),
    steps,
  };
}

// Điều phối toàn bộ luồng POST /api/agent-runs ở server và trả về { status, body } chuẩn HTTP
export async function runAgentChainForUser({
  user,
  body,
  env = process.env,
  fetchImpl = fetch,
  runChain = runAgentChain,
  recordRun = noopRecordRun,
  now = Date.now,
} = {}) {
  const safeEnv = env ?? {};

  // Bước 1: Kiểm tra cờ bật đầu tiên, trước cả xác thực để route như không tồn tại khi tắt
  if (!isAgentChainEnabled(safeEnv)) {
    return { status: 404, body: { error: "Không tìm thấy." } };
  }

  // Bước 2: Xác thực bác sĩ, kiểm tra mã ca, quyền xem ca qua hàm dùng chung và chuẩn hóa payload
  const authError = checkOcrDoctorAuth(user, "chạy chuỗi agent");
  if (authError) return authError;

  const caseId = typeof body?.caseId === "string" ? body.caseId.trim() : "";
  if (!caseId || !CASE_REF_RE.test(caseId)) {
    return { status: 400, body: { error: "Mã ca khám không hợp lệ." } };
  }

  const caseCheck = getCaseForUser(user, caseId);
  if (caseCheck.status !== 200) return { status: caseCheck.status, body: caseCheck.body };

  const payloadCheck = normalizeMergeSourcesPayload(body);
  if (!payloadCheck.ok) return { status: payloadCheck.status, body: { error: payloadCheck.error } };

  // Bước 3: Chặn các nguồn chưa hỗ trợ ở giai đoạn 1 của chuỗi agent
  if (payloadCheck.doctorNote.trim()) {
    return {
      status: 400,
      body: { error: "Chuỗi agent thử nghiệm chưa hỗ trợ ghi chú bác sĩ. Hãy dùng nút Gộp thường." },
    };
  }
  if (!payloadCheck.speechText.trim() && !payloadCheck.handwritingText.trim()) {
    return { status: 400, body: { error: "Chuỗi agent cần có lời trao đổi hoặc ghi chú viết tay." } };
  }

  // Bước 4: Nếu không bật chế độ giả thì chuỗi agent chỉ chạy Live và cần có khóa Claude
  const isMock = isAgentChainMock(safeEnv);
  if (!isMock) {
    const isDemoMode = String(safeEnv.DEMO_MODE ?? "").trim().toLowerCase() === "true";
    if (isDemoMode) {
      return { status: 400, body: { error: "Chuỗi agent chỉ chạy ở chế độ Live (DEMO_MODE=false)." } };
    }
    if (!String(safeEnv.ANTHROPIC_API_KEY ?? "").trim()) {
      return { status: 503, body: { error: "Chưa cấu hình khóa dịch vụ cho chuỗi agent." } };
    }
  }

  // Bước 5: Chạy chuỗi agent với bộ A1..A5 (giả cục bộ hoặc Live) và đo thời gian thực thi
  const agents = isMock
    ? createMockAgentSet({ payload: payloadCheck })
    : createAgentSet({ payload: payloadCheck, env: safeEnv, fetchImpl });
  const startedMs = now();
  const startedAt = new Date(startedMs);
  let chainResult;
  try {
    chainResult = await runChain({
      caseCode: caseId,
      input: { speechText: payloadCheck.speechText, labText: "", imageRef: "" },
      agents,
    });
  } catch {
    chainResult = { status: "error", degraded: false, steps: [] };
  }
  const finishedMs = now();
  const finishedAt = new Date(finishedMs);
  const durationMs = Math.max(0, finishedMs - startedMs);

  // Bước 8: Ghi metadata vận hành (bỏ qua khi chạy giả để không làm sai số liệu giám sát); lỗi ghi không được làm hỏng phản hồi
  if (!isMock && typeof recordRun === "function") {
    try {
      await recordRun({ userId: user.id, caseRef: caseId, result: chainResult, startedAt, finishedAt });
    } catch {
      // Bỏ qua mọi lỗi ghi metadata để vẫn trả kết quả cho bác sĩ
    }
  }

  const agentRun = sanitizeAgentRunForResponse(chainResult);

  // Bước 6: Ánh xạ trạng thái chuỗi sang phản hồi HTTP chuẩn kèm agentRun
  if (chainResult?.status === "blocked") {
    return { status: 422, body: { error: "Bản nháp bị chặn bởi bước soát an toàn.", agentRun } };
  }
  if (chainResult?.status === "timeout") {
    return { status: 504, body: { error: "Chuỗi agent quá thời gian chờ.", agentRun } };
  }
  if (chainResult?.status !== "ok") {
    return { status: 502, body: { error: "Chuỗi agent gặp lỗi tạm thời.", agentRun } };
  }

  const rawCombinedInput = [payloadCheck.speechText, payloadCheck.handwritingText]
    .filter(Boolean)
    .join("\n");

  const sanitized = sanitizeAndValidateMergedBullets({
    aiText: typeof chainResult.draft === "string" ? chainResult.draft : "",
    activeSources: payloadCheck.activeSources,
    computedLabs: payloadCheck.computedLabs,
    rawCombinedInput,
    doctorNote: "",
  });

  if (sanitized.textBulletCount === 0 || sanitized.bulletCount === 0) {
    return { status: 422, body: { error: EMPTY_BULLETS_ERROR, agentRun } };
  }

  const draft = composeVietYDraft({
    caseRecord: caseCheck.body.case,
    speechText: payloadCheck.speechText,
    handwritingText: payloadCheck.handwritingText,
    doctorNote: "",
    // Chạy giả: thêm một ý đầu có nhãn rõ để bản sao chép/tải về không bị nhầm với kết quả Claude thật
    bulletDraft: isMock ? `${buildMockNoticeBullet(payloadCheck.activeSources[0])}\n${sanitized.draft}` : sanitized.draft,
    computedLabs: payloadCheck.computedLabs,
  });

  return {
    status: 200,
    body: {
      mode: isMock ? "demo" : "live",
      provider: isMock ? "agent-chain-mock" : "agent-chain",
      draft,
      bulletCount: sanitized.bulletCount,
      sourcesUsed: [...payloadCheck.activeSources],
      durationMs,
      agentRun,
    },
  };
}
