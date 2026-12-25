// Dịch vụ lọc triệu chứng từ lời ghi âm ở server: kiểm quyền bác sĩ & ca khám, che PII trước khi gửi AI và hậu kiểm chặt.
// Xuất extractSymptoms({ user, body, env, fetchImpl }). Tuyệt đối không lưu dữ liệu khám và không log nội dung.

import { describeUpstreamError } from "../ai/upstream-error.js";
import { getCaseForUser } from "../cases.js";
import { MERGE_MAX_TEXT_FIELD_LEN } from "../merge/constants.js";
import { maskResidualPii } from "../merge/pii-and-rx-guard.js";
import {
  generateMergeWithClaude,
  generateMergeWithGemini,
  resolveMergeProvider,
} from "../merge/providers.js";
import { checkOcrDoctorAuth } from "../ocr/ocr-service.js";
import { SYMPTOM_SYSTEM_PROMPT } from "./constants.js";
import { buildDemoSymptomItems, checkSymptoms } from "./symptom-check.js";

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

// Chọn nhà cung cấp AI cho lọc triệu chứng: tôn trọng MERGE_PROVIDER/OCR_PROVIDER nếu có, mặc định ưu tiên Gemini
function resolveSymptomProvider(env) {
  const hasExplicit = Boolean(String(env?.MERGE_PROVIDER ?? "").trim() || String(env?.OCR_PROVIDER ?? "").trim());
  if (hasExplicit) return resolveMergeProvider(env);
  if (String(env?.GEMINI_API_KEY ?? "").trim()) {
    return { ok: true, providerName: "gemini", adapter: generateMergeWithGemini };
  }
  if (String(env?.ANTHROPIC_API_KEY ?? "").trim()) {
    return { ok: true, providerName: "claude", adapter: generateMergeWithClaude };
  }
  return { ok: true, providerName: "gemini", adapter: generateMergeWithGemini };
}

// Thực thi luồng lọc triệu chứng ở server và trả về { status, body } chuẩn HTTP
export async function extractSymptoms({ user, body, env = process.env, fetchImpl = fetch } = {}) {
  const authError = checkOcrDoctorAuth(user, "lọc triệu chứng");
  if (authError) return authError;

  const caseId = typeof body?.caseId === "string" ? body.caseId.trim() : "";
  if (!caseId) return { status: 400, body: { error: "Mã ca khám không hợp lệ." } };

  // Kiểm quyền xem ca khám bắt buộc qua hàm dùng chung getCaseForUser -> canViewCase
  const caseCheck = getCaseForUser(user, caseId);
  if (caseCheck.status !== 200) return { status: caseCheck.status, body: caseCheck.body };

  if (!body || typeof body !== "object" || Array.isArray(body) || typeof body.speechText !== "string") {
    return { status: 400, body: { error: "Trường lời trao đổi phải là chuỗi văn bản." } };
  }

  const normalizedSpeech = body.speechText.replace(/\r\n?/g, "\n").replace(CONTROL_CHARS_RE, "");
  if (normalizedSpeech.length > MERGE_MAX_TEXT_FIELD_LEN) {
    return { status: 400, body: { error: "Lời trao đổi vượt quá độ dài cho phép." } };
  }
  if (!normalizedSpeech.trim()) {
    return { status: 400, body: { error: "Chưa có lời trao đổi để tìm triệu chứng." } };
  }

  const safeEnv = env ?? {};
  const providerCheck = resolveSymptomProvider(safeEnv);
  if (!providerCheck.ok) return { status: providerCheck.status, body: { error: providerCheck.error } };

  // Che PII trước khi rời server và bỏ ký tự <, > để ngăn thoát thẻ <du_lieu>; dùng chính bản này đối chiếu câu gốc
  const safeSpeech = maskResidualPii(normalizedSpeech).replace(/[<>]/g, "");
  if (!safeSpeech.trim()) {
    return { status: 200, body: { mode: "live", provider: providerCheck.providerName, items: [], durationMs: 0 } };
  }

  const isDemoMode = String(safeEnv.DEMO_MODE ?? "").trim().toLowerCase() === "true";
  if (isDemoMode) {
    const items = buildDemoSymptomItems(safeSpeech);
    return {
      status: 200,
      body: { mode: "demo", provider: providerCheck.providerName, items, durationMs: 0 },
    };
  }

  const startMs = Date.now();
  const userPrompt = `Dữ liệu lời trao đổi của ca khám:\n<du_lieu>\n${safeSpeech.trim()}\n</du_lieu>`;
  const aiResult = await providerCheck.adapter({
    userPrompt,
    systemPrompt: SYMPTOM_SYSTEM_PROMPT,
    responseMimeType: "application/json",
    env: safeEnv,
    fetchImpl,
  });
  if (!aiResult.ok) {
    // Có mã lý do thì báo đúng tên việc đang làm, không báo nhầm thành lỗi gộp hồ sơ
    const error = aiResult.reason ? describeUpstreamError("Dịch vụ tìm triệu chứng", aiResult.reason) : aiResult.error;
    return { status: aiResult.status, body: { error } };
  }

  let items;
  try {
    items = checkSymptoms({ aiText: aiResult.text, speechText: safeSpeech });
  } catch {
    return {
      status: 422,
      body: { error: "Phản hồi lọc triệu chứng từ dịch vụ AI không đúng định dạng JSON hợp lệ." },
    };
  }

  return {
    status: 200,
    body: {
      mode: "live",
      provider: providerCheck.providerName,
      items,
      durationMs: Date.now() - startMs,
    },
  };
}
