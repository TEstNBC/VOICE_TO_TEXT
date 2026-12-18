// Adapter gọi Google Gemini (generateContent) để đọc ảnh hoặc PDF ở server.
// Xuất recognizeWithGemini({ bytes, mimeType, env, fetchImpl, prompt, maxTokens, timeoutMs, responseMimeType }); gửi key qua header x-goog-api-key.

import {
  DEFAULT_GEMINI_OCR_MODEL,
  HANDWRITING_OCR_PROMPT,
  OCR_MAX_TOKENS,
  OCR_TIMEOUT_MS,
} from "../constants.js";
import { ocrUpstreamError, readProviderApiKey } from "./shared.js";

const GEMINI_MODEL_PATTERN = /^[a-zA-Z0-9._-]+$/;

// Gửi ảnh hoặc PDF dạng inline_data tới Gemini API (không đưa API key lên URL) và ghép văn bản trả về
export async function recognizeWithGemini({
  bytes,
  mimeType,
  env = process.env,
  fetchImpl = fetch,
  prompt = HANDWRITING_OCR_PROMPT,
  maxTokens = OCR_MAX_TOKENS,
  timeoutMs = OCR_TIMEOUT_MS,
  responseMimeType,
} = {}) {
  const keyCheck = readProviderApiKey(env, "GEMINI_API_KEY");
  if (!keyCheck.ok) {
    return keyCheck;
  }

  const model =
    typeof env?.GEMINI_OCR_MODEL === "string" && env.GEMINI_OCR_MODEL.trim()
      ? env.GEMINI_OCR_MODEL.trim()
      : DEFAULT_GEMINI_OCR_MODEL;

  if (!GEMINI_MODEL_PATTERN.test(model)) {
    return {
      ok: false,
      status: 503,
      error: "Cấu hình mô hình đọc chữ viết tay không hợp lệ.",
    };
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const payload = {
    contents: [
      {
        parts: [
          { inline_data: { mime_type: mimeType, data: Buffer.from(bytes).toString("base64") } },
          { text: prompt },
        ],
      },
    ],
  };

  // Chỉ gắn generationConfig khi có yêu cầu responseMimeType hoặc maxTokens cụ thể
  const generationConfig = {};
  if (typeof responseMimeType === "string" && responseMimeType.trim()) {
    generationConfig.responseMimeType = responseMimeType.trim();
  }
  if (typeof maxTokens === "number" && Number.isFinite(maxTokens) && maxTokens > 0) {
    generationConfig.maxOutputTokens = maxTokens;
  }
  if (Object.keys(generationConfig).length > 0) {
    payload.generationConfig = generationConfig;
  }

  try {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        "x-goog-api-key": keyCheck.apiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response || !response.ok) {
      return ocrUpstreamError();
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

    const finishReason = data?.candidates?.[0]?.finishReason;
    if (!text && finishReason === "MAX_TOKENS") {
      return { ok: false, status: 502, error: "Nội dung ảnh/PDF quá dài vượt giới hạn đọc một lần. Vui lòng tách nhỏ từng trang và thử lại." };
    }
    if (!text) return ocrUpstreamError();

    // finishReason "MAX_TOKENS" nghĩa là Gemini còn chép dở thì bị cắt; báo cờ truncated để cảnh báo bác sĩ
    return { ok: true, text, truncated: finishReason === "MAX_TOKENS" };
  } catch {
    return ocrUpstreamError();
  }
}
