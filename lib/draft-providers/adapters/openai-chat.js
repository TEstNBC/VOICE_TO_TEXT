// T116: phần gọi mạng chung cho các nhà dùng chuẩn OpenAI Chat Completions (fpt-llm, openai-compatible).
// Khóa chỉ nằm ở header Authorization (không có khóa thì không gửi header). Lỗi chỉ mang mã `reason` cố định,
// không bao giờ mang thân phản hồi hay nội dung khám.

import { classifyUpstreamException, classifyUpstreamResponse } from "../../ai/upstream-error.js";
import { extractReplyText } from "../../ocr/providers/fpt-llm.js";

export const DRAFT_TIMEOUT_MS = 120_000;
// Bản nháp tối đa khoảng 11.000 ký tự tiếng Việt nên chừa đủ token cho phần trả lời
export const DRAFT_MAX_TOKENS = 8192;

// config: { endpoint, model, apiKey (có thể rỗng), headroom }; trả { ok, text } | { ok:false, status:502, reason }
// T119: system (tùy chọn) = prompt hệ thống gửi bằng vai "system" riêng; không truyền thì giữ y như T116
export async function callOpenAiChat({ config, prompt, system = "", images = [], fetchImpl, timeoutMs, maxTokens }) {
  const content = [{ type: "text", text: prompt }];
  for (const image of images) {
    const base64 = Buffer.from(image.bytes).toString("base64");
    content.push({ type: "image_url", image_url: { url: `data:${image.mime};base64,${base64}` } });
  }
  const headers = { "content-type": "application/json" };
  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
  const payload = {
    model: config.model,
    messages: [...(system ? [{ role: "system", content: system }] : []), { role: "user", content }],
    max_tokens: maxTokens + (config.headroom ?? 0),
    temperature: 0,
  };
  try {
    const response = await fetchImpl(config.endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response || !response.ok) {
      return { ok: false, status: 502, reason: await classifyUpstreamResponse(response) };
    }
    const data = await response.json();
    const choice = data?.choices?.[0];
    const text = extractReplyText(choice?.message?.content);
    if (!text) return { ok: false, status: 502, reason: choice?.finish_reason === "length" ? "too_long" : "empty" };
    // T119: chỉ thêm truncated:true khi model chạm giới hạn độ dài (OCR dùng để cảnh báo văn bản bị cắt)
    return choice?.finish_reason === "length" ? { ok: true, text, truncated: true } : { ok: true, text };
  } catch (error) {
    return { ok: false, status: 502, reason: classifyUpstreamException(error) };
  }
}
