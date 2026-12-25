// Chọn nhà cung cấp AI (claude | gemini) và adapter gọi Claude/Gemini để gộp thông tin hồ sơ ở server.
// Xuất resolveMergeProvider, generateMergeWithClaude và generateMergeWithGemini; khóa chỉ đọc ở server, redirect: "error".

import {
  classifyUpstreamException,
  classifyUpstreamResponse,
  describeUpstreamError,
} from "../ai/upstream-error.js";
import {
  DEFAULT_ANTHROPIC_OCR_MODEL,
  DEFAULT_GEMINI_OCR_MODEL,
  GEMINI_THINKING_HEADROOM,
} from "../ocr/constants.js";
import { claudeThinkingOption } from "../ocr/providers/claude.js";
import {
  MERGE_MAX_TOKENS,
  MERGE_PROVIDERS,
  MERGE_SYSTEM_PROMPT,
  MERGE_TIMEOUT_MS,
} from "./constants.js";

const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";
const GEMINI_MODEL_PATTERN = /^[a-zA-Z0-9._-]+$/;

// Đọc khóa API từ biến môi trường server, trả 503 chung chung nếu thiếu (không lộ tên biến)
function readMergeApiKey(env, envKeyName) {
  const apiKey = typeof env?.[envKeyName] === "string" ? env[envKeyName].trim() : "";
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error: "Chưa cấu hình khóa dịch vụ gộp hồ sơ trên máy chủ.",
    };
  }
  return { ok: true, apiKey };
}

// Trả về lỗi 502 kèm mã lý do chuẩn khi upstream gặp sự cố, không bao giờ làm lộ khóa gốc
function mergeUpstreamError(reason = "unknown") {
  return {
    ok: false,
    status: 502,
    error: describeUpstreamError("Dịch vụ gộp hồ sơ", reason),
    reason,
  };
}

// Chọn nhà cung cấp gộp hồ sơ: ưu tiên MERGE_PROVIDER; nếu trống lấy theo OCR_PROVIDER (fpt -> claude)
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
      adapter: rawMerge === "gemini" ? generateMergeWithGemini : generateMergeWithClaude,
    };
  }

  const rawOcr = String(env?.OCR_PROVIDER ?? "claude").trim().toLowerCase() || "claude";
  if (rawOcr === "claude" || rawOcr === "fpt") {
    return { ok: true, providerName: "claude", adapter: generateMergeWithClaude };
  }
  if (rawOcr === "gemini") {
    return { ok: true, providerName: "gemini", adapter: generateMergeWithGemini };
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

// Gọi Google Gemini generateContent qua header x-goog-api-key (không gắn key lên URL)
export async function generateMergeWithGemini({
  userPrompt,
  systemPrompt = MERGE_SYSTEM_PROMPT,
  responseMimeType,
  env = process.env,
  fetchImpl = fetch,
} = {}) {
  const keyCheck = readMergeApiKey(env, "GEMINI_API_KEY");
  if (!keyCheck.ok) return keyCheck;

  const model =
    (typeof env?.GEMINI_MERGE_MODEL === "string" && env.GEMINI_MERGE_MODEL.trim()) ||
    (typeof env?.GEMINI_OCR_MODEL === "string" && env.GEMINI_OCR_MODEL.trim()) ||
    DEFAULT_GEMINI_OCR_MODEL;

  if (!GEMINI_MODEL_PATTERN.test(model)) {
    return {
      ok: false,
      status: 503,
      error: "Cấu hình mô hình gộp hồ sơ không hợp lệ.",
    };
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  try {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        "x-goog-api-key": keyCheck.apiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: { maxOutputTokens: MERGE_MAX_TOKENS + GEMINI_THINKING_HEADROOM, ...(responseMimeType ? { responseMimeType } : {}) },
      }),
      redirect: "error",
      signal: AbortSignal.timeout(MERGE_TIMEOUT_MS),
    });

    if (!response || !response.ok) {
      return mergeUpstreamError(await classifyUpstreamResponse(response));
    }

    const data = await response.json();
    const parts = Array.isArray(data?.candidates?.[0]?.content?.parts)
      ? data.candidates[0].content.parts
      : [];
    const text = parts
      .filter((part) => typeof part?.text === "string")
      .map((part) => part.text)
      .join("\n")
      .trim();

    // Không dùng bản nháp bị cắt dở khi Gemini chạm giới hạn độ dài
    const finishReason = data?.candidates?.[0]?.finishReason;
    if (finishReason === "MAX_TOKENS") return mergeUpstreamError("too_long");

    return text ? { ok: true, text } : mergeUpstreamError("empty");
  } catch (error) {
    return mergeUpstreamError(classifyUpstreamException(error));
  }
}
