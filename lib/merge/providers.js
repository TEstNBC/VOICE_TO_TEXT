// Chọn nhà cung cấp AI (claude | gemini), adapter gọi Claude ở server và re-export adapter Gemini.
// Xuất resolveMergeProvider, generateMergeWithClaude và generateMergeWithGemini; khóa chỉ đọc ở server, redirect: "error".

import {
  classifyUpstreamException,
  classifyUpstreamResponse,
} from "../ai/upstream-error.js";
import { DEFAULT_ANTHROPIC_OCR_MODEL } from "../ocr/constants.js";
import { claudeThinkingOption } from "../ocr/providers/claude.js";
import {
  MERGE_MAX_TOKENS,
  MERGE_PROVIDERS,
  MERGE_SYSTEM_PROMPT,
  MERGE_TIMEOUT_MS,
} from "./constants.js";
import { generateMergeWithGemini } from "./providers-gemini.js";
import { generateMergeWithOpenAiCompat } from "./providers-openai-compatible.js";
import { mergeUpstreamError, readMergeApiKey } from "./providers-shared.js";

export { generateMergeWithGemini } from "./providers-gemini.js";
export { generateMergeWithOpenAiCompat } from "./providers-openai-compatible.js";

const MERGE_ADAPTERS = {
  claude: generateMergeWithClaude,
  gemini: generateMergeWithGemini,
  "openai-compatible": generateMergeWithOpenAiCompat,
};

const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";

// Chọn nhà cung cấp gộp hồ sơ: ưu tiên MERGE_PROVIDER; nếu trống lấy theo OCR_PROVIDER (fpt, fpt-llm -> claude)
export function resolveMergeProvider(env = process.env) {
  const rawMerge = String(env?.MERGE_PROVIDER ?? "").trim().toLowerCase();

  if (rawMerge) {
    if (!MERGE_PROVIDERS.includes(rawMerge)) {
      return {
        ok: false,
        status: 503,
        error: "Cấu hình nhà cung cấp gộp hồ sơ không hợp lệ.",
      };
    }
    return {
      ok: true,
      providerName: rawMerge,
      adapter: MERGE_ADAPTERS[rawMerge],
    };
  }

  const rawOcr = String(env?.OCR_PROVIDER ?? "claude").trim().toLowerCase() || "claude";
  // Gộp hồ sơ chưa hỗ trợ FPT nên fpt và fpt-llm đều chuyển sang claude
  if (rawOcr === "claude" || rawOcr === "fpt" || rawOcr === "fpt-llm") {
    return { ok: true, providerName: "claude", adapter: generateMergeWithClaude };
  }
  if (rawOcr === "gemini") {
    return { ok: true, providerName: "gemini", adapter: generateMergeWithGemini };
  }
  if (rawOcr === "openai-compatible") {
    return { ok: true, providerName: "openai-compatible", adapter: generateMergeWithOpenAiCompat };
  }

  return {
    ok: false,
    status: 503,
    error: "Cấu hình nhà cung cấp gộp hồ sơ không hợp lệ.",
  };
}

// Gọi Anthropic Claude Messages API ở server để tóm tắt và gắn nguồn từng ý
export async function generateMergeWithClaude({
  userPrompt,
  systemPrompt = MERGE_SYSTEM_PROMPT,
  env = process.env,
  fetchImpl = fetch,
} = {}) {
  const keyCheck = readMergeApiKey(env, "ANTHROPIC_API_KEY");
  if (!keyCheck.ok) return keyCheck;

  const model =
    (typeof env?.ANTHROPIC_MERGE_MODEL === "string" && env.ANTHROPIC_MERGE_MODEL.trim()) ||
    (typeof env?.ANTHROPIC_OCR_MODEL === "string" && env.ANTHROPIC_OCR_MODEL.trim()) ||
    DEFAULT_ANTHROPIC_OCR_MODEL;

  try {
    const response = await fetchImpl(ANTHROPIC_MESSAGES_URL, {
      method: "POST",
      headers: {
        "x-api-key": keyCheck.apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: MERGE_MAX_TOKENS,
        ...claudeThinkingOption(model),
        system: systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
      }),
      redirect: "error",
      signal: AbortSignal.timeout(MERGE_TIMEOUT_MS),
    });

    if (!response || !response.ok) {
      return mergeUpstreamError(await classifyUpstreamResponse(response));
    }

    const data = await response.json();
    const blocks = Array.isArray(data?.content) ? data.content : [];
    const text = blocks
      .filter((block) => block?.type === "text" && typeof block.text === "string")
      .map((block) => block.text)
      .join("\n")
      .trim();

    return text ? { ok: true, text } : mergeUpstreamError("empty");
  } catch (error) {
    return mergeUpstreamError(classifyUpstreamException(error));
  }
}
