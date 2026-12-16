// Adapter gọi Anthropic Claude (Messages API) để đọc ảnh hoặc PDF ở server.
// Xuất recognizeWithClaude({ bytes, mimeType, env, fetchImpl, prompt, maxTokens, timeoutMs }).

import {
  DEFAULT_ANTHROPIC_OCR_MODEL,
  HANDWRITING_OCR_PROMPT,
  OCR_TIMEOUT_MS,
} from "../constants.js";
import { ocrUpstreamError, readProviderApiKey } from "./shared.js";

const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";

// Gửi ảnh hoặc PDF dạng base64 tới Claude Messages API và ghép các khối văn bản trả về
export async function recognizeWithClaude({
  bytes,
  mimeType,
  env = process.env,
  fetchImpl = fetch,
  prompt = HANDWRITING_OCR_PROMPT,
  maxTokens = 1024,
  timeoutMs = OCR_TIMEOUT_MS,
} = {}) {
  const keyCheck = readProviderApiKey(env, "ANTHROPIC_API_KEY");
  if (!keyCheck.ok) {
    return keyCheck;
  }

  const model =
    typeof env?.ANTHROPIC_OCR_MODEL === "string" && env.ANTHROPIC_OCR_MODEL.trim()
      ? env.ANTHROPIC_OCR_MODEL.trim()
      : DEFAULT_ANTHROPIC_OCR_MODEL;

  const base64Data = Buffer.from(bytes).toString("base64");
  const mediaBlock =
    mimeType === "application/pdf"
      ? {
          type: "document",
          source: {
            type: "base64",
            media_type: "application/pdf",
            data: base64Data,
          },
        }
      : {
          type: "image",
          source: {
            type: "base64",
            media_type: mimeType,
            data: base64Data,
          },
        };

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
        max_tokens: maxTokens,
        messages: [
          {
            role: "user",
            content: [mediaBlock, { type: "text", text: prompt }],
          },
        ],
      }),
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response || !response.ok) {
      return ocrUpstreamError();
    }

    const data = await response.json();
    const blocks = Array.isArray(data?.content) ? data.content : [];
    const text = blocks
      .filter((block) => block?.type === "text" && typeof block.text === "string")
      .map((block) => block.text)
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
