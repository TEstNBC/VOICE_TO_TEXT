// T116: nhà "gemini" (Google generateContent). GEMINI_API_KEY, model GEMINI_DRAFT_MODEL (mặc định như OCR).
// Ảnh gửi dạng inline_data; khóa chỉ ở header x-goog-api-key, không bao giờ lên URL.

import { classifyUpstreamException, classifyUpstreamResponse } from "../../ai/upstream-error.js";
import { DEFAULT_GEMINI_OCR_MODEL, GEMINI_THINKING_HEADROOM } from "../../ocr/constants.js";
import { GEMINI_MODEL_PATTERN } from "../../ocr/providers/gemini.js";
import { readSetting } from "../../ocr/providers/fpt-llm.js";
import { readProviderApiKey } from "../../ocr/providers/shared.js";
import { DRAFT_MAX_TOKENS, DRAFT_TIMEOUT_MS } from "./openai-chat.js";

export const NAME = "gemini";
const LABEL = "Google Gemini";

function readConfig(env) {
  const keyCheck = readProviderApiKey(env, "GEMINI_API_KEY");
  if (!keyCheck.ok) return { ok: false, status: 503, error: "Chưa cấu hình dịch vụ soạn nháp này trên máy chủ." };
  const model = readSetting(env?.GEMINI_DRAFT_MODEL, DEFAULT_GEMINI_OCR_MODEL);
  if (!GEMINI_MODEL_PATTERN.test(model)) {
    return { ok: false, status: 503, error: "Cấu hình dịch vụ soạn nháp này trên máy chủ không hợp lệ." };
  }
  return { ok: true, apiKey: keyCheck.apiKey, model };
}

export function describe(env) {
  const config = readConfig(env);
  return config.ok ? { ok: true, label: LABEL } : config;
}

export async function compose({
  prompt,
  images = [],
  env = process.env,
  fetchImpl = fetch,
  timeoutMs = DRAFT_TIMEOUT_MS,
  maxTokens = DRAFT_MAX_TOKENS,
} = {}) {
  const config = readConfig(env);
  if (!config.ok) return config;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:generateContent`;
  const parts = images.map((image) => ({
    inline_data: { mime_type: image.mime, data: Buffer.from(image.bytes).toString("base64") },
  }));
  parts.push({ text: prompt });
  const payload = { contents: [{ parts }], generationConfig: { maxOutputTokens: maxTokens + GEMINI_THINKING_HEADROOM } };
  try {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "x-goog-api-key": config.apiKey, "content-type": "application/json" },
      body: JSON.stringify(payload),
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response || !response.ok) return { ok: false, status: 502, reason: await classifyUpstreamResponse(response) };
    const data = await response.json();
    const candidate = data?.candidates?.[0];
    const text = (Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [])
      .filter((part) => typeof part?.text === "string")
      .map((part) => part.text)
      .join("\n")
      .trim();
    if (!text) return { ok: false, status: 502, reason: candidate?.finishReason === "MAX_TOKENS" ? "too_long" : "empty" };
    return { ok: true, text };
  } catch (error) {
    return { ok: false, status: 502, reason: classifyUpstreamException(error) };
  }
}
