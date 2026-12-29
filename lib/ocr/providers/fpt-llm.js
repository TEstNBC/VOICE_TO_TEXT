// Adapter gọi FPT AI (chuẩn OpenAI Chat Completions) để đọc ảnh ở server; chưa đọc được PDF.
// Xuất recognizeWithFptLlm (cùng chữ ký và kiểu trả về với gemini.js); key chỉ gửi qua header Authorization.

import {
  classifyUpstreamException,
  classifyUpstreamResponse,
  describeUpstreamError,
} from "../../ai/upstream-error.js";
import {
  DEFAULT_FPT_LLM_MODEL,
  DEFAULT_FPT_LLM_URL,
  FPT_LLM_THINKING_HEADROOM,
  HANDWRITING_OCR_PROMPT,
  OCR_MAX_TOKENS,
  OCR_TIMEOUT_MS,
} from "../constants.js";
import { readProviderApiKey } from "./shared.js";

export const FPT_LLM_MODEL_PATTERN = /^[a-zA-Z0-9._-]+$/;
const FPT_LLM_HOST_RE = /(?:^|\.)(?:fpt\.ai|fptcloud\.com)$/i;
export const FPT_LLM_IMAGE_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"];
const OCR_SERVICE_NAME = "Dịch vụ đọc chữ viết tay";
const PDF_ERROR =
  "Dịch vụ FPT chưa đọc được PDF. Vui lòng chụp ảnh (PNG/JPG/WebP) rồi gửi lại.";

// Lỗi 502 kèm mã lý do chuẩn để dịch vụ gọi phía trên báo đúng tên việc đang làm
function fptLlmUpstreamError(reason) {
  return { ok: false, status: 502, error: describeUpstreamError(OCR_SERVICE_NAME, reason), reason };
}

// Đọc biến môi trường dạng chuỗi, trống thì dùng mặc định
export function readSetting(value, fallback) {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

// Chỉ nhận địa chỉ https không kèm tài khoản, query hay hash; trả null nếu không hợp lệ
export function buildEndpoint(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return null;
    // Chỉ nhận máy chủ của FPT để lỡ cấu hình nhầm cũng không gọi sang API trả phí khác
    if (!FPT_LLM_HOST_RE.test(url.hostname)) return null;
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}/chat/completions`;
  } catch {
    return null;
  }
}

// Lấy chữ trả lời (chuỗi hoặc mảng phần text) và bỏ phần model "suy nghĩ" ở đầu
export function extractReplyText(content) {
  const raw = Array.isArray(content)
    ? content
        .filter((part) => part?.type === "text" && typeof part.text === "string")
        .map((part) => part.text)
        .join("\n")
    : typeof content === "string"
      ? content
      : "";
  // Qwen có thể trả phần suy nghĩ chỉ kèm thẻ đóng </think> (thẻ mở đã nằm sẵn trong prompt):
  // luôn lấy phần sau thẻ </think> cuối cùng; còn <think> chưa đóng (bị cắt) thì coi như rỗng
  const lastClose = raw.lastIndexOf("</think>");
  if (lastClose >= 0) return raw.slice(lastClose + "</think>".length).trim();
  if (/<think>/.test(raw)) return "";
  return raw.trim();
}

// Gửi ảnh dạng data URL tới FPT AI và trả về văn bản đọc được.
// Không gửi response_format vì chưa biết FPT có hỗ trợ; prompt phiếu xét nghiệm đã yêu cầu JSON
export async function recognizeWithFptLlm({
  bytes,
  mimeType,
  env = process.env,
  fetchImpl = fetch,
  prompt = HANDWRITING_OCR_PROMPT,
  maxTokens = OCR_MAX_TOKENS,
  timeoutMs = OCR_TIMEOUT_MS,
} = {}) {
  const keyCheck = readProviderApiKey(env, "FPT_LLM_API_KEY");
  if (!keyCheck.ok) return keyCheck;

  const model = readSetting(env?.FPT_LLM_MODEL, DEFAULT_FPT_LLM_MODEL);
  if (!FPT_LLM_MODEL_PATTERN.test(model)) {
    return { ok: false, status: 503, error: "Cấu hình mô hình đọc chữ viết tay không hợp lệ." };
  }

  const endpoint = buildEndpoint(readSetting(env?.FPT_LLM_URL, DEFAULT_FPT_LLM_URL));
  if (!endpoint) {
    return { ok: false, status: 503, error: "Cấu hình địa chỉ dịch vụ FPT không hợp lệ." };
  }

  // Chặn trước khi gọi mạng: FPT chỉ nhận ảnh
  if (mimeType === "application/pdf") return { ok: false, status: 400, error: PDF_ERROR };
  if (!FPT_LLM_IMAGE_MIME_TYPES.includes(mimeType)) {
    return { ok: false, status: 400, error: "Dịch vụ FPT chỉ nhận ảnh PNG, JPG hoặc WebP." };
  }

  const dataUrl = `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}`;
  const payload = {
    model,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          { type: "image_url", image_url: { url: dataUrl } },
        ],
      },
    ],
    max_tokens: maxTokens + FPT_LLM_THINKING_HEADROOM,
    temperature: 0,
  };

  try {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${keyCheck.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response || !response.ok) {
      return fptLlmUpstreamError(await classifyUpstreamResponse(response));
    }

    const data = await response.json();
    const choice = data?.choices?.[0];
    const text = extractReplyText(choice?.message?.content);
    const truncated = choice?.finish_reason === "length";

    if (!text) return fptLlmUpstreamError(truncated ? "too_long" : "empty");
    return { ok: true, text, truncated };
  } catch (error) {
    return fptLlmUpstreamError(classifyUpstreamException(error));
  }
}
