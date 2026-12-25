// Điều phối gộp thông tin hồ sơ: xác thực bác sĩ, kiểm quyền ca khám qua getCaseForUser (canViewCase), chạy Demo hoặc Live AI và hậu kiểm.
// Xuất mergeCaseRecord({ user, body, env, fetchImpl }). Tuyệt đối không lưu dữ liệu khám và không log nội dung/API key.

import { getCaseForUser } from "../cases.js";
import { checkOcrDoctorAuth } from "../ocr/ocr-service.js";
import { formatKeptSymptomBullets } from "./bullet-demo-builder.js";
import {
  buildDemoMergedBullets,
  sanitizeAndValidateMergedBullets,
} from "./bullet-sanitizer.js";
import { MERGE_SOURCE_KEYS } from "./constants.js";
import { maskResidualPii } from "./pii-and-rx-guard.js";
import { resolveMergeProvider } from "./providers.js";
import { normalizeMergeSourcesPayload } from "./request-validator.js";
import { composeVietYDraft } from "./viet-y-draft-composer.js";

// Tạo prompt đầu vào liệt kê rõ từng nguồn thực tế có dữ liệu để AI chỉ tóm tắt đúng nguồn đó
function buildMergeUserPrompt({ speechText, handwritingText, computedLabs, doctorNote }) {
  // Che SĐT, CCCD, email, nhãn tên/địa chỉ trước khi dữ liệu rời khỏi server sang AI ngoài
  const safeSpeech = maskResidualPii(speechText);
  const safeHandwriting = maskResidualPii(handwritingText);
  const safeDoctor = maskResidualPii(doctorNote);
  const parts = ["Dữ liệu các nguồn của ca khám (chỉ dùng các nguồn có mặt dưới đây):"];

  if (safeSpeech.trim()) parts.push(`\n[Nguồn: ${MERGE_SOURCE_KEYS.SPEECH}]\n${safeSpeech.trim()}`);
  if (safeHandwriting.trim()) parts.push(`\n[Nguồn: ${MERGE_SOURCE_KEYS.HANDWRITING}]\n${safeHandwriting.trim()}`);
  if (safeDoctor.trim()) parts.push(`\n[Nguồn: ${MERGE_SOURCE_KEYS.DOCTOR}]\n${safeDoctor.trim()}`);
  if (computedLabs.length > 0) {
    parts.push(
      `\nLưu ý: Có ${computedLabs.length} chỉ số xét nghiệm sẽ được hệ thống máy chủ tự ghép riêng bên dưới; không cần viết lại dòng [Nguồn: ${MERGE_SOURCE_KEYS.LAB}].`
    );
  }
  return parts.join("\n");
}

// Lắp ráp bản nháp Việt Y và đóng gói kết quả HTTP 200 đồng nhất cho cả 3 nhánh (Demo, Lab-only, Live AI)
function buildComposedSuccess({ mode, providerName, caseRecord, payload, bulletDraft, bulletCount, durationMs }) {
  const draft = composeVietYDraft({
    caseRecord,
    speechText: payload.speechText,
    handwritingText: payload.handwritingText,
    doctorNote: payload.doctorNote,
    bulletDraft,
    computedLabs: payload.computedLabs,
  });
  return {
    status: 200,
    body: { mode, provider: providerName, draft, bulletCount, sourcesUsed: [...payload.activeSources], durationMs },
  };
}

// Thực thi luồng gộp hồ sơ ở server và trả về { status, body } chuẩn HTTP
export async function mergeCaseRecord({ user, body, env = process.env, fetchImpl = fetch } = {}) {
  const authError = checkOcrDoctorAuth(user, "gộp hồ sơ");
  if (authError) return authError;

  const caseId = typeof body?.caseId === "string" ? body.caseId.trim() : "";
  if (!caseId) return { status: 400, body: { error: "Mã ca khám không hợp lệ." } };

  // Kiểm quyền xem ca khám bắt buộc qua hàm dùng chung getCaseForUser -> canViewCase
  const caseCheck = getCaseForUser(user, caseId);
  if (caseCheck.status !== 200) return { status: caseCheck.status, body: caseCheck.body };

  const payloadCheck = normalizeMergeSourcesPayload(body);
  if (!payloadCheck.ok) return { status: payloadCheck.status, body: { error: payloadCheck.error } };

  const safeEnv = env ?? {};
  const providerCheck = resolveMergeProvider(safeEnv);
  if (!providerCheck.ok) return { status: providerCheck.status, body: { error: providerCheck.error } };

  const caseRecord = caseCheck.body.case;
  const isDemoMode = String(safeEnv.DEMO_MODE ?? "").trim().toLowerCase() === "true";
  if (isDemoMode) {
    const demo = buildDemoMergedBullets(payloadCheck);
    if (demo.bulletCount === 0) {
      return { status: 400, body: { error: "Chưa có dữ liệu từ nguồn nào để gộp bản nháp." } };
    }
    return buildComposedSuccess({
      mode: "demo",
      providerName: providerCheck.providerName,
      caseRecord,
      payload: payloadCheck,
      bulletDraft: demo.draft,
      bulletCount: demo.bulletCount,
      durationMs: 0,
    });
  }

  const useKept = Array.isArray(payloadCheck.keptSymptoms);
  const keptBullets = useKept ? formatKeptSymptomBullets(payloadCheck.keptSymptoms) : [];
  const keptSection = keptBullets.length > 0 ? ["LỜI TRAO ĐỔI", ...keptBullets].join("\n") : "";
  const aiActiveSources = new Set(payloadCheck.activeSources);
  if (useKept) aiActiveSources.delete(MERGE_SOURCE_KEYS.SPEECH);
  const aiSpeechText = useKept ? "" : payloadCheck.speechText;

  const hasTextSources = Boolean(
    aiSpeechText.trim() || payloadCheck.handwritingText.trim() || payloadCheck.doctorNote.trim()
  );

  // Nếu không còn nguồn chữ nào cần gửi AI (chỉ có xét nghiệm và/hoặc triệu chứng đã chọn), tự ghép tại server
  if (!hasTextSources) {
    const labOnly = sanitizeAndValidateMergedBullets({
      aiText: "",
      activeSources: aiActiveSources,
      computedLabs: payloadCheck.computedLabs,
      rawCombinedInput: "",
      doctorNote: "",
    });
    const totalBullets = keptBullets.length + labOnly.bulletCount;
    if (totalBullets === 0) {
      return { status: 400, body: { error: "Chưa có dữ liệu từ nguồn nào để gộp bản nháp." } };
    }
    return buildComposedSuccess({
      mode: "live",
      providerName: providerCheck.providerName,
      caseRecord,
      payload: payloadCheck,
      bulletDraft: [keptSection, labOnly.draft].filter(Boolean).join("\n\n"),
      bulletCount: totalBullets,
      durationMs: 0,
    });
  }

  const startMs = Date.now();
  const userPrompt = buildMergeUserPrompt({ ...payloadCheck, speechText: aiSpeechText });
  const aiResult = await providerCheck.adapter({ userPrompt, env: safeEnv, fetchImpl });
  if (!aiResult.ok) return { status: aiResult.status, body: { error: aiResult.error } };

  const rawCombinedInput = [aiSpeechText, payloadCheck.handwritingText, payloadCheck.doctorNote]
    .filter(Boolean)
    .join("\n");

  const sanitized = sanitizeAndValidateMergedBullets({
    aiText: aiResult.text,
    activeSources: aiActiveSources,
    computedLabs: payloadCheck.computedLabs,
    rawCombinedInput,
    doctorNote: payloadCheck.doctorNote,
  });

  if (sanitized.textBulletCount === 0 || sanitized.bulletCount === 0) {
    return {
      status: 422,
      body: {
        error: "Không tạo được dòng tóm tắt hợp lệ có gắn nguồn từ dữ liệu hiện tại. Vui lòng kiểm tra lại nội dung nguồn.",
      },
    };
  }

  return buildComposedSuccess({
    mode: "live",
    providerName: providerCheck.providerName,
    caseRecord,
    payload: payloadCheck,
    bulletDraft: [keptSection, sanitized.draft].filter(Boolean).join("\n\n"),
    bulletCount: keptBullets.length + sanitized.bulletCount,
    durationMs: Date.now() - startMs,
  });
}
