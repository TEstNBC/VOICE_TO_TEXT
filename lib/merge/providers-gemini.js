// Adapter gọi Google Gemini generateContent ở server để gộp thông tin hồ sơ.
// Khóa API chỉ đọc ở server qua header x-goog-api-key, luôn đặt redirect: "error".

import {
  classifyUpstreamException,
  classifyUpstreamResponse,
} from "../ai/upstream-error.js";
import {
  DEFAULT_GEMINI_OCR_MODEL,
  GEMINI_THINKING_HEADROOM,
} from "../ocr/constants.js";
import {
  MERGE_MAX_TOKENS,
  MERGE_SYSTEM_PROMPT,
  MERGE_TIMEOUT_MS,
} from "./constants.js";
import { mergeUpstreamError, readMergeApiKey } from "./providers-shared.js";

const GEMINI_MODEL_PATTERN = /^[a-zA-Z0-9._-]+$/;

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
