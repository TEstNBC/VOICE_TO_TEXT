// T116: nhà "fpt-llm" (FPT AI, chuẩn OpenAI). Tái dùng địa chỉ, khóa, model của adapter OCR fpt-llm (T114 không đổi):
// FPT_LLM_API_KEY, FPT_LLM_MODEL, FPT_LLM_URL. Chỉ nhận máy chủ FPT (buildEndpoint).

import { DEFAULT_FPT_LLM_MODEL, DEFAULT_FPT_LLM_URL, FPT_LLM_THINKING_HEADROOM } from "../../ocr/constants.js";
import { FPT_LLM_MODEL_PATTERN, buildEndpoint, readSetting } from "../../ocr/providers/fpt-llm.js";
import { readProviderApiKey } from "../../ocr/providers/shared.js";
import { DRAFT_MAX_TOKENS, DRAFT_TIMEOUT_MS, callOpenAiChat } from "./openai-chat.js";

export const NAME = "fpt-llm";
const LABEL = "FPT AI";

function readConfig(env) {
  const keyCheck = readProviderApiKey(env, "FPT_LLM_API_KEY");
  if (!keyCheck.ok) return { ok: false, status: 503, error: "Chưa cấu hình dịch vụ FPT trên máy chủ." };
  const model = readSetting(env?.FPT_LLM_MODEL, DEFAULT_FPT_LLM_MODEL);
  const endpoint = buildEndpoint(readSetting(env?.FPT_LLM_URL, DEFAULT_FPT_LLM_URL));
  if (!FPT_LLM_MODEL_PATTERN.test(model) || !endpoint) {
    return { ok: false, status: 503, error: "Cấu hình dịch vụ FPT trên máy chủ không hợp lệ." };
  }
  return { ok: true, apiKey: keyCheck.apiKey, model, endpoint, headroom: FPT_LLM_THINKING_HEADROOM };
}

// Cho sổ đăng ký: trả { ok:true, label } khi cấu hình dùng được (không lộ khóa/địa chỉ/model)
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
  return callOpenAiChat({ config, prompt, images, fetchImpl, timeoutMs, maxTokens });
}
