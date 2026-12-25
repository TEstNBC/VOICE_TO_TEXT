// Adapter gọi Anthropic Claude (Messages API) để đọc ảnh hoặc PDF ở server.
// Xuất recognizeWithClaude({ bytes, mimeType, env, fetchImpl, prompt, maxTokens, timeoutMs }).

import {
  classifyUpstreamException,
  classifyUpstreamResponse,
  describeUpstreamError,
} from "../../ai/upstream-error.js";
import {
  DEFAULT_ANTHROPIC_OCR_MODEL,
  HANDWRITING_OCR_PROMPT,
  OCR_MAX_TOKENS,
  OCR_TIMEOUT_MS,
} from "../constants.js";
import { readProviderApiKey } from "./shared.js";

const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";
const OCR_SERVICE_NAME = "Dịch vụ đọc chữ viết tay";

// Trả lỗi 502 kèm mã lý do chuẩn để dịch vụ gọi phía trên báo rõ cho bác sĩ
function claudeUpstreamError(reason) {
  return {
    ok: false,
    status: 502,
    error: describeUpstreamError(OCR_SERVICE_NAME, reason),
    reason,
  };
}
// Dòng Claude 5.x tự "suy nghĩ" trước khi trả lời; token suy nghĩ tính vào max_tokens nên làm văn bản bị cắt và chậm.
// Đọc chữ chỉ cần chép lại, nên tắt suy nghĩ (đã thử với API thật: trả 200, nhanh hơn và đầy đủ hơn; "disabled" bị API từ chối).
// Model cũ không nhận tham số này. Alias không theo mẫu (ví dụ claude-sonnet-latest) sẽ không được gửi tham số, hãy ghi tên model đầy đủ trong .env.
const CLAUDE_5X_MODEL_PATTERN = /^claude-(?:fable|opus|sonnet|haiku)-5/;

// Trả phần tham số thinking phù hợp với model (rỗng nếu model không thuộc dòng 5.x)
export function claudeThinkingOption(model) {
  return CLAUDE_5X_MODEL_PATTERN.test(model)
    ? { thinking: { type: "between_tools" } }
    : {};
}

// Gửi ảnh hoặc PDF dạng base64 tới Claude Messages API và ghép các khối văn bản trả về
export async function recognizeWithClaude({
  bytes,
  mimeType,
  env = process.env,
  fetchImpl = fetch,
  prompt = HANDWRITING_OCR_PROMPT,
  maxTokens = OCR_MAX_TOKENS,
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
        ...claudeThinkingOption(model),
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
      return claudeUpstreamError(await classifyUpstreamResponse(response));
    }

    const data = await response.json();
    const blocks = Array.isArray(data?.content) ? data.content : [];
    const text = blocks
      .filter((block) => block?.type === "text" && typeof block.text === "string")
      .map((block) => block.text)
      .join("\n")
      .trim();

    if (!text) {
      return claudeUpstreamError("empty");
    }

    // stop_reason "max_tokens" nghĩa là Claude còn chép dở thì bị cắt; báo để bác sĩ không tin văn bản thiếu
    return { ok: true, text, truncated: data?.stop_reason === "max_tokens" };
  } catch (error) {
    return claudeUpstreamError(classifyUpstreamException(error));
  }
}
