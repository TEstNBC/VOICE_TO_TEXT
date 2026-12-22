// Client gọi Anthropic Claude Messages API dùng chung cho các agent phía server (A1, A4, A5).
// Xuất callClaudeText, escapeAngles và sanitizeLine.
// Khóa API chỉ đọc từ env.ANTHROPIC_API_KEY; mọi thông điệp lỗi là chuỗi cố định, không lộ dữ liệu ca hay khóa.

import { DEFAULT_ANTHROPIC_OCR_MODEL } from "../ocr/constants.js";
import { claudeThinkingOption } from "../ocr/providers/claude.js";

import { maskResidualPii } from "../merge/pii-and-rx-guard.js";

const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";
const DEFAULT_MAX_TOKENS = 2048;
const DEFAULT_TIMEOUT_MS = 30000;

// Chuẩn hóa NFKC (số/chữ fullwidth về ASCII) RỒI MỚI che PII, để SĐT/CCCD viết bằng chữ số fullwidth không lọt qua regex ASCII
export function maskForModel(text) {
  return maskResidualPii(String(text ?? "").normalize("NFKC"));
}

// Vô hiệu hóa mọi ký tự < > (kể cả dạng fullwidth sau NFKC) để dữ liệu không thể đóng/mở thẻ <du_lieu> hay tạo thẻ khác
export function escapeAngles(text) {
  return String(text ?? "")
    .normalize("NFKC")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Trường một dòng (mã ca, ý lời khám, tên/giá trị xét nghiệm): thoát thẻ và gộp xuống dòng về một dòng duy nhất
export function sanitizeLine(text) {
  return escapeAngles(text).replace(/\s*[\r\n]+\s*/g, " ").trim();
}

// Chọn tên model theo thứ tự ưu tiên: ANTHROPIC_MERGE_MODEL -> ANTHROPIC_OCR_MODEL -> mặc định
function resolveAnthropicModel(env) {
  return (
    (typeof env?.ANTHROPIC_MERGE_MODEL === "string" &&
      env.ANTHROPIC_MERGE_MODEL.trim()) ||
    (typeof env?.ANTHROPIC_OCR_MODEL === "string" &&
      env.ANTHROPIC_OCR_MODEL.trim()) ||
    DEFAULT_ANTHROPIC_OCR_MODEL
  );
}

// Gọi Claude Messages API và trả về chuỗi văn bản đã nối từ các khối text
export async function callClaudeText({
  env = process.env,
  fetchImpl = fetch,
  system,
  user,
  maxTokens = DEFAULT_MAX_TOKENS,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  signal,
} = {}) {
  const apiKey =
    typeof env?.ANTHROPIC_API_KEY === "string"
      ? env.ANTHROPIC_API_KEY.trim()
      : "";
  if (!apiKey) {
    const err = new Error("Thiếu khóa API cho dịch vụ Claude.");
    err.code = "NO_API_KEY";
    throw err;
  }

  const model = resolveAnthropicModel(env);
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const requestSignal = signal
    ? AbortSignal.any([signal, timeoutSignal])
    : timeoutSignal;

  let response;
  try {
    response = await fetchImpl(ANTHROPIC_MESSAGES_URL, {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        ...claudeThinkingOption(model),
        ...(system ? { system } : {}),
        messages: [{ role: "user", content: user }],
      }),
      redirect: "error",
      signal: requestSignal,
    });
  } catch (err) {
    // Orchestrator hủy bằng reason tùy biến (GLOBAL_TIMEOUT/STEP_TIMEOUT): giữ nguyên reason để không mất code
    if (signal?.aborted) throw signal.reason ?? err;
    if (err?.name === "AbortError" || err?.name === "TimeoutError") {
      throw err;
    }
    // Lỗi mạng thoáng qua: gắn code NETWORK để orchestrator có thể thử lại 1 lần
    const netErr = new Error("Không thể kết nối tới dịch vụ Claude.");
    netErr.code = "NETWORK";
    throw netErr;
  }

  if (!response) {
    throw new Error("Dịch vụ Claude không trả về phản hồi hợp lệ.");
  }

  // Giữ nguyên mã HTTP trên err.status để orchestrator quyết định retry (429/5xx) hay dừng (4xx)
  if (!response.ok) {
    const err = new Error("Dịch vụ Claude trả về lỗi HTTP.");
    err.status = response.status;
    throw err;
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("Phản hồi từ dịch vụ Claude không phải JSON hợp lệ.");
  }

  if (!data || typeof data !== "object" || !Array.isArray(data.content)) {
    throw new Error("Phản hồi từ dịch vụ Claude sai cấu trúc.");
  }

  // Phản hồi bị cắt vì hết token thì không được dùng như kết quả đầy đủ
  if (data.stop_reason === "max_tokens") {
    throw new Error("Phản hồi từ dịch vụ Claude bị cắt do hết giới hạn token.");
  }

  const text = data.content
    .filter((block) => block?.type === "text" && typeof block.text === "string")
    .map((block) => block.text)
    .join("\n")
    .trim();

  if (!text) {
    throw new Error("Phản hồi từ dịch vụ Claude không có nội dung văn bản.");
  }

  return text;
}
