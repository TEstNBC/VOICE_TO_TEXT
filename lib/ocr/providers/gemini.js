// Adapter gọi Google Gemini (generateContent) để đọc chữ viết tay từ ảnh ghi chú ở server.
// Xuất recognizeWithGemini({ bytes, mimeType, env, fetchImpl }); bắt buộc gửi key qua header x-goog-api-key.

import {
  DEFAULT_GEMINI_OCR_MODEL,
  HANDWRITING_OCR_PROMPT,
  OCR_TIMEOUT_MS,
} from "../constants.js";
import { ocrUpstreamError, readProviderApiKey } from "./shared.js";

const GEMINI_MODEL_PATTERN = /^[a-zA-Z0-9._-]+$/;

// Gửi ảnh dạng inline_data tới Gemini API (không đưa API key lên URL) và ghép văn bản trả về
export async function recognizeWithGemini({
  bytes,
  mimeType,
  env = process.env,
  fetchImpl = fetch,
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
        contents: [
          {
            parts: [
              {
                inline_data: {
                  mime_type: mimeType,
                  data: Buffer.from(bytes).toString("base64"),
                },
              },
              { text: HANDWRITING_OCR_PROMPT },
            ],
          },
        ],
      }),
      redirect: "error",
      signal: AbortSignal.timeout(OCR_TIMEOUT_MS),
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

    if (!text) {
      return ocrUpstreamError();
    }

    return { ok: true, text };
  } catch {
    return ocrUpstreamError();
  }
}
