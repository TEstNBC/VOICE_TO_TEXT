// T114: gọi chat completion của FPT (chuẩn OpenAI) với văn bản + vài ảnh. Tái dùng địa chỉ, khóa, model,
// cách lấy chữ sau </think> và phân loại lỗi của adapter OCR fpt-llm. Khóa chỉ nằm ở header Authorization.
// Kết quả lỗi chỉ mang mã `reason` cố định, không bao giờ mang thân phản hồi hay nội dung của FPT.

import { classifyUpstreamException, classifyUpstreamResponse } from "../ai/upstream-error.js";
import { DEFAULT_FPT_LLM_MODEL, DEFAULT_FPT_LLM_URL, FPT_LLM_THINKING_HEADROOM } from "../ocr/constants.js";
import {
  FPT_LLM_MODEL_PATTERN,
  buildEndpoint,
  extractReplyText,
  readSetting,
} from "../ocr/providers/fpt-llm.js";
import { readProviderApiKey } from "../ocr/providers/shared.js";

export const FPT_DRAFT_TIMEOUT_MS = 120_000;
// Bản nháp tối đa khoảng 11.000 ký tự tiếng Việt nên chừa đủ token cho phần trả lời
export const FPT_DRAFT_MAX_TOKENS = 8192;

// Đọc cấu hình FPT từ env; thiếu khóa hoặc sai cấu hình trả lỗi 503 (câu cố định)
export function readFptChatConfig(env) {
  const keyCheck = readProviderApiKey(env, "FPT_LLM_API_KEY");
  if (!keyCheck.ok) return { ok: false, status: 503, error: "Chưa cấu hình dịch vụ FPT trên máy chủ." };
  const model = readSetting(env?.FPT_LLM_MODEL, DEFAULT_FPT_LLM_MODEL);
  const endpoint = buildEndpoint(readSetting(env?.FPT_LLM_URL, DEFAULT_FPT_LLM_URL));
  if (!FPT_LLM_MODEL_PATTERN.test(model) || !endpoint) {
    return { ok: false, status: 503, error: "Cấu hình dịch vụ FPT trên máy chủ không hợp lệ." };
  }
  return { ok: true, apiKey: keyCheck.apiKey, model, endpoint };
}

// Gửi một lượt hỏi: prompt + danh sách ảnh { mime, bytes }; trả { ok, text } hoặc { ok:false, reason } / lỗi cấu hình
export async function chatWithFpt({
  prompt,
  images = [],
  env = process.env,
  fetchImpl = fetch,
  timeoutMs = FPT_DRAFT_TIMEOUT_MS,
  maxTokens = FPT_DRAFT_MAX_TOKENS,
} = {}) {
  const config = readFptChatConfig(env);
  if (!config.ok) return config;

  const content = [{ type: "text", text: prompt }];
  for (const image of images) {
    const base64 = Buffer.from(image.bytes).toString("base64");
    content.push({ type: "image_url", image_url: { url: `data:${image.mime};base64,${base64}` } });
  }
  const payload = {
    model: config.model,
    messages: [{ role: "user", content }],
    max_tokens: maxTokens + FPT_LLM_THINKING_HEADROOM,
    temperature: 0,
  };

  try {
    const response = await fetchImpl(config.endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${config.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify(payload),
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response || !response.ok) {
      return { ok: false, status: 502, reason: await classifyUpstreamResponse(response) };
    }
    const data = await response.json();
    const choice = data?.choices?.[0];
    const text = extractReplyText(choice?.message?.content);
    if (!text) return { ok: false, status: 502, reason: choice?.finish_reason === "length" ? "too_long" : "empty" };
    return { ok: true, text };
  } catch (error) {
    return { ok: false, status: 502, reason: classifyUpstreamException(error) };
  }
}
