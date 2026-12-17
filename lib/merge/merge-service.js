// Điều phối gộp thông tin hồ sơ: xác thực bác sĩ, kiểm quyền ca khám qua getCaseForUser (canViewCase), chạy Demo hoặc Live AI và hậu kiểm.
// Xuất mergeCaseRecord({ user, body, env, fetchImpl }). Tuyệt đối không lưu dữ liệu khám và không log nội dung/API key.

import { getCaseForUser } from "../cases.js";
import { checkOcrDoctorAuth } from "../ocr/ocr-service.js";
import {
  buildDemoMergedBullets,
  sanitizeAndValidateMergedBullets,
} from "./bullet-sanitizer.js";
import { MERGE_SOURCE_KEYS } from "./constants.js";
import { maskResidualPii } from "./pii-and-rx-guard.js";
import { resolveMergeProvider } from "./providers.js";
import { normalizeMergeSourcesPayload } from "./request-validator.js";

// Tạo prompt đầu vào liệt kê rõ từng nguồn thực tế có dữ liệu để AI chỉ tóm tắt đúng nguồn đó
function buildMergeUserPrompt({
  speechText,
  handwritingText,
  computedLabs,
  doctorNote,
}) {
  // Che SĐT, CCCD, email, nhãn tên/địa chỉ trước khi dữ liệu rời khỏi server sang AI ngoài
  speechText = maskResidualPii(speechText);
  handwritingText = maskResidualPii(handwritingText);
  doctorNote = maskResidualPii(doctorNote);
  const parts = ["Dữ liệu các nguồn của ca khám (chỉ dùng các nguồn có mặt dưới đây):"];

  if (speechText.trim()) {
    parts.push(`\n[Nguồn: ${MERGE_SOURCE_KEYS.SPEECH}]\n${speechText.trim()}`);
  }
  if (handwritingText.trim()) {
    parts.push(`\n[Nguồn: ${MERGE_SOURCE_KEYS.HANDWRITING}]\n${handwritingText.trim()}`);
  }
  if (doctorNote.trim()) {
    parts.push(`\n[Nguồn: ${MERGE_SOURCE_KEYS.DOCTOR}]\n${doctorNote.trim()}`);
  }
  if (computedLabs.length > 0) {
    parts.push(
      `\nLưu ý: Có ${computedLabs.length} chỉ số xét nghiệm sẽ được hệ thống máy chủ tự ghép riêng bên dưới; không cần viết lại dòng [Nguồn: ${MERGE_SOURCE_KEYS.LAB}].`
    );
  }

  return parts.join("\n");
}

// Thực thi luồng gộp hồ sơ ở server và trả về { status, body } chuẩn HTTP
export async function mergeCaseRecord({
  user,
  body,
  env = process.env,
  fetchImpl = fetch,
} = {}) {
  const authError = checkOcrDoctorAuth(user, "gộp hồ sơ");
  if (authError) return authError;

  const caseId = typeof body?.caseId === "string" ? body.caseId.trim() : "";
  if (!caseId) {
    return { status: 400, body: { error: "Mã ca khám không hợp lệ." } };
  }

  // Kiểm quyền xem ca khám bắt buộc qua hàm dùng chung getCaseForUser -> canViewCase
  const caseCheck = getCaseForUser(user, caseId);
  if (caseCheck.status !== 200) {
    return { status: caseCheck.status, body: caseCheck.body };
  }

  const payloadCheck = normalizeMergeSourcesPayload(body);
  if (!payloadCheck.ok) {
    return { status: payloadCheck.status, body: { error: payloadCheck.error } };
  }

  const safeEnv = env ?? {};
  const providerCheck = resolveMergeProvider(safeEnv);
  if (!providerCheck.ok) {
    return { status: providerCheck.status, body: { error: providerCheck.error } };
  }

  const isDemoMode = String(safeEnv.DEMO_MODE ?? "").trim().toLowerCase() === "true";
  if (isDemoMode) {
    const demo = buildDemoMergedBullets(payloadCheck);
    if (demo.bulletCount === 0) {
      return {
        status: 400,
        body: { error: "Chưa có dữ liệu từ nguồn nào để gộp bản nháp." },
      };
    }
    return {
      status: 200,
      body: {
        mode: "demo",
        provider: providerCheck.providerName,
        draft: demo.draft,
        bulletCount: demo.bulletCount,
        sourcesUsed: [...payloadCheck.activeSources],
        durationMs: 0,
      },
    };
  }

  const hasTextSources = Boolean(
    payloadCheck.speechText.trim() ||
      payloadCheck.handwritingText.trim() ||
      payloadCheck.doctorNote.trim()
  );

  // Nếu ca chỉ có bảng xét nghiệm (không có nguồn chữ), ghép chuẩn từ server mà không cần gọi AI ngoài
  if (!hasTextSources) {
    const labOnly = sanitizeAndValidateMergedBullets({
      aiText: "",
      activeSources: payloadCheck.activeSources,
      computedLabs: payloadCheck.computedLabs,
      rawCombinedInput: "",
      doctorNote: "",
    });
    if (labOnly.bulletCount === 0) {
      return {
        status: 400,
        body: { error: "Chưa có dữ liệu từ nguồn nào để gộp bản nháp." },
      };
    }
    return {
      status: 200,
      body: {
        mode: "live",
        provider: providerCheck.providerName,
        draft: labOnly.draft,
        bulletCount: labOnly.bulletCount,
        sourcesUsed: [...payloadCheck.activeSources],
        durationMs: 0,
      },
    };
  }

  const startMs = Date.now();
  const userPrompt = buildMergeUserPrompt(payloadCheck);
  const aiResult = await providerCheck.adapter({
    userPrompt,
    env: safeEnv,
    fetchImpl,
  });

  if (!aiResult.ok) {
    return { status: aiResult.status, body: { error: aiResult.error } };
  }

  const rawCombinedInput = [
    payloadCheck.speechText,
    payloadCheck.handwritingText,
    payloadCheck.doctorNote,
  ]
    .filter(Boolean)
    .join("\n");

  const sanitized = sanitizeAndValidateMergedBullets({
    aiText: aiResult.text,
    activeSources: payloadCheck.activeSources,
    computedLabs: payloadCheck.computedLabs,
    rawCombinedInput,
    doctorNote: payloadCheck.doctorNote,
  });

  if (sanitized.textBulletCount === 0 || sanitized.bulletCount === 0) {
    return {
      status: 422,
      body: {
        error:
          "Không tạo được dòng tóm tắt hợp lệ có gắn nguồn từ dữ liệu hiện tại. Vui lòng kiểm tra lại nội dung nguồn.",
      },
    };
  }

  return {
    status: 200,
    body: {
      mode: "live",
      provider: providerCheck.providerName,
      draft: sanitized.draft,
      bulletCount: sanitized.bulletCount,
      sourcesUsed: [...payloadCheck.activeSources],
      durationMs: Date.now() - startMs,
    },
  };
}
