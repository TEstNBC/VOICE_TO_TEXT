// T116: nhà "claude" (Anthropic Messages API), MẶC ĐỊNH TẮT: chỉ chạy khi có trong DRAFT_PROVIDERS (quy định công ty
// không dùng API trả phí). ANTHROPIC_API_KEY, model ANTHROPIC_DRAFT_MODEL (mặc định như OCR). Khóa chỉ ở header x-api-key.

import { classifyUpstreamException, classifyUpstreamResponse } from "../../ai/upstream-error.js";
import { DEFAULT_ANTHROPIC_OCR_MODEL } from "../../ocr/constants.js";
import { claudeThinkingOption } from "../../ocr/providers/claude.js";
import { readSetting } from "../../ocr/providers/fpt-llm.js";
import { readProviderApiKey } from "../../ocr/providers/shared.js";
import { DRAFT_MAX_TOKENS, DRAFT_TIMEOUT_MS } from "./openai-chat.js";

export const NAME = "claude";
const LABEL = "Claude (API)";
const MESSAGES_URL = "https://api.anthropic.com/v1/messages";
const MODEL_PATTERN = /^[a-zA-Z0-9._:-]+$/;

function readConfig(env) {
  const keyCheck = readProviderApiKey(env, "ANTHROPIC_API_KEY");
  if (!keyCheck.ok) return { ok: false, status: 503, error: "Chưa cấu hình dịch vụ soạn nháp này trên máy chủ." };
  const model = readSetting(env?.ANTHROPIC_DRAFT_MODEL, DEFAULT_ANTHROPIC_OCR_MODEL);
  if (!MODEL_PATTERN.test(model)) {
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
  const content = images.map((image) => ({
    type: "image",
    source: { type: "base64", media_type: image.mime, data: Buffer.from(image.bytes).toString("base64") },
  }));
  content.push({ type: "text", text: prompt });
  try {
    const response = await fetchImpl(MESSAGES_URL, {
      method: "POST",
      headers: { "x-api-key": config.apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: config.model,
        max_tokens: maxTokens,
        ...claudeThinkingOption(config.model),
        messages: [{ role: "user", content }],
      }),
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response || !response.ok) return { ok: false, status: 502, reason: await classifyUpstreamResponse(response) };
    const data = await response.json();
    const text = (Array.isArray(data?.content) ? data.content : [])
      .filter((block) => block?.type === "text" && typeof block.text === "string")
      .map((block) => block.text)
      .join("\n")
      .trim();
    if (!text) return { ok: false, status: 502, reason: data?.stop_reason === "max_tokens" ? "too_long" : "empty" };
    return { ok: true, text };
  } catch (error) {
    return { ok: false, status: 502, reason: classifyUpstreamException(error) };
  }
}
