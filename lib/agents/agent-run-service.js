// Dịch vụ chạy chuỗi agent A1 -> (A2, A3) -> A4 -> A5 cho bác sĩ, trả cùng hình dạng với /api/gop-ho-so.
// Tuyệt đối không import lib/db/index.js để unit test chạy độc lập; route sẽ tiêm hàm recordRun thật.
// Không lưu nội dung khám, không đưa văn bản khám hay chi tiết lỗi nhà cung cấp vào phản hồi.

import { getCaseForUser } from "../cases.js";
import { sanitizeAndValidateMergedBullets } from "../merge/bullet-sanitizer.js";
import { normalizeMergeSourcesPayload } from "../merge/request-validator.js";
import { composeVietYDraft } from "../merge/viet-y-draft-composer.js";
import { checkOcrDoctorAuth } from "../ocr/ocr-service.js";
import { sanitizeAgentRunForResponse } from "./agent-run-response.js";
import { createAgentSet } from "./agent-set.js";
import { buildMockNoticeBullet, createMockAgentSet } from "./agent-set-mock.js";
import { runAgentChain } from "./orchestrator.js";
import { COMPARE_TIMEOUT_MS, startRereadCompare } from "./reread-runner.js";

// Khớp quy tắc mã ca của run-recorder.js
const CASE_REF_RE = /^CA-\d{1,6}$/;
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

// Điều phối toàn bộ luồng POST /api/agent-runs ở server và trả về { status, body } chuẩn HTTP
export async function runAgentChainForUser({
  user,
  body,
  files,
  env = process.env,
  fetchImpl = fetch,
  runChain = runAgentChain,
  recordRun = noopRecordRun,
  now = Date.now,
  compareTimeoutMs = COMPARE_TIMEOUT_MS,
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
  if (Array.isArray(payloadCheck.keptSymptoms)) {
    return { status: 400, body: { error: "Chuỗi agent thử nghiệm chưa hỗ trợ triệu chứng đã chọn. Hãy dùng nút Gộp thường." } };
  }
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
  // Đối chiếu ảnh chạy song song với chuỗi; kết quả giữ riêng để không lọt vào chainResult/run-recorder
  const compareAbort = new AbortController();
  const comparing = startRereadCompare({
    payload: payloadCheck,
    // Chế độ giả không gọi OCR thật (tốn tiền): bỏ qua đối chiếu ảnh
    files: isMock ? null : files,
    user,
    caseId,
    env: safeEnv,
    fetchImpl,
    signal: compareAbort.signal,
    timeoutMs: compareTimeoutMs,
  });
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

  // Chuỗi dừng trước A2/A3 thì không có chỗ gắn cảnh báo, hủy luôn cho khỏi chờ.
  // Ngược lại chỉ chờ phần còn lại của hạn đối chiếu (tính từ lúc bắt đầu).
  const hasCompareStep = chainResult?.steps?.some((step) => ["A2", "A3"].includes(step?.agentId));
  if (!hasCompareStep) compareAbort.abort();
  const agentRun = sanitizeAgentRunForResponse(chainResult, await comparing);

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
