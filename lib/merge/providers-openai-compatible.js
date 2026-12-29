// T119: adapter gộp hồ sơ / lọc triệu chứng qua máy chủ bất kỳ nói chuẩn OpenAI Chat Completions (scope "merge").
// Cấu hình chỉ ở server (.env, xem lib/ai/openai-compat.js). Khóa chỉ nằm ở header Authorization, không theo chuyển hướng.
// Prompt hệ thống (luật cấm chẩn đoán/kê thuốc, gắn nguồn) gửi bằng vai "system" riêng, dữ liệu ở vai "user".

import { callOpenAiCompat, readOpenAiCompatConfig } from "../ai/openai-compat.js";
import { MERGE_MAX_TOKENS, MERGE_SYSTEM_PROMPT, MERGE_TIMEOUT_MS } from "./constants.js";
import { mergeUpstreamError } from "./providers-shared.js";

// Chữ ký giống generateMergeWithGemini; responseMimeType không dùng (hậu kiểm JSON do dịch vụ gọi tự lo)
export async function generateMergeWithOpenAiCompat({
  userPrompt,
  systemPrompt = MERGE_SYSTEM_PROMPT,
  env = process.env,
  fetchImpl = fetch,
} = {}) {
  const cfg = readOpenAiCompatConfig(env, "merge", "Chưa cấu hình dịch vụ gộp hồ sơ trên máy chủ.");
  if (!cfg.ok) return cfg;

  const result = await callOpenAiCompat({
    config: cfg.config,
    system: systemPrompt,
    prompt: userPrompt,
    fetchImpl,
    timeoutMs: MERGE_TIMEOUT_MS,
    maxTokens: MERGE_MAX_TOKENS,
  });
  if (!result.ok) return mergeUpstreamError(result.reason);
  // Không dùng bản nháp bị cắt dở khi model chạm giới hạn độ dài
  if (result.truncated) return mergeUpstreamError("too_long");
  return { ok: true, text: result.text };
}
