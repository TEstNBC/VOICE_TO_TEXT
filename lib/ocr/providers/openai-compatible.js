// T119: adapter đọc ảnh qua máy chủ bất kỳ nói chuẩn OpenAI Chat Completions (nhà "openai-compatible").
// Cùng chữ ký và kiểu trả về với recognizeWithFptLlm; cấu hình ở .env (xem lib/ai/openai-compat.js), khóa chỉ ở header Authorization.
// Chỉ nhận ảnh PNG/JPG/WebP (PDF bị từ chối trước khi gọi mạng). scope "ocr" cho chữ viết tay, "lab" cho phiếu xét nghiệm.

import { callOpenAiCompat, readOpenAiCompatConfig } from "../../ai/openai-compat.js";
import { describeUpstreamError } from "../../ai/upstream-error.js";
import { HANDWRITING_OCR_PROMPT, OCR_MAX_TOKENS, OCR_TIMEOUT_MS } from "../constants.js";
import { FPT_LLM_IMAGE_MIME_TYPES } from "./fpt-llm.js";

const PDF_ERROR = "Nhà cung cấp AI này chưa đọc được PDF. Vui lòng chụp ảnh (PNG/JPG/WebP) rồi gửi lại.";
const CONFIG_ERROR = "Chưa cấu hình đầy đủ dịch vụ đọc ảnh trên máy chủ.";
const SERVICE_NAMES = { ocr: "Dịch vụ đọc chữ viết tay", lab: "Dịch vụ đọc phiếu xét nghiệm" };

export async function recognizeWithOpenAiCompat({
  bytes,
  mimeType,
  env = process.env,
  fetchImpl = fetch,
  prompt = HANDWRITING_OCR_PROMPT,
  maxTokens = OCR_MAX_TOKENS,
  timeoutMs = OCR_TIMEOUT_MS,
  scope = "ocr",
} = {}) {
  // Chặn trước khi gọi mạng: chỉ nhận ảnh
  if (mimeType === "application/pdf") return { ok: false, status: 400, error: PDF_ERROR };
  if (!FPT_LLM_IMAGE_MIME_TYPES.includes(mimeType)) {
    return { ok: false, status: 400, error: "Nhà cung cấp AI này chỉ nhận ảnh PNG, JPG hoặc WebP." };
  }

  const cfg = readOpenAiCompatConfig(env, scope, CONFIG_ERROR);
  if (!cfg.ok) return cfg;

  const result = await callOpenAiCompat({
    config: cfg.config,
    prompt,
    images: [{ mime: mimeType, bytes }],
    fetchImpl,
    timeoutMs,
    maxTokens,
  });
  if (!result.ok) {
    return {
      ok: false,
      status: 502,
      error: describeUpstreamError(SERVICE_NAMES[scope] ?? SERVICE_NAMES.ocr, result.reason),
      reason: result.reason,
    };
  }
  return { ok: true, text: result.text, truncated: result.truncated === true };
}

// Bản dùng cho phiếu xét nghiệm: cùng adapter nhưng lấy model/cấu hình theo scope "lab"
export function recognizeLabWithOpenAiCompat(options = {}) {
  return recognizeWithOpenAiCompat({ ...options, scope: "lab" });
}
