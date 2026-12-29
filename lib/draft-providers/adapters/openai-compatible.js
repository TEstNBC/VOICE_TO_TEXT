// T116: nhà "openai-compatible": máy chủ bất kỳ nói chuẩn OpenAI Chat Completions (cấu hình ở .env, không từ trình duyệt).
// DRAFT_OPENAI_COMPAT_URL (địa chỉ đầy đủ tới .../chat/completions), _API_KEY (tùy chọn), _MODEL (bắt buộc), _LABEL.
// Địa chỉ: https; http chỉ cho loopback; cấm tài khoản/mật khẩu, hash, query. Không theo chuyển hướng.

import { readSetting } from "../../ocr/providers/fpt-llm.js";
import { DRAFT_MAX_TOKENS, DRAFT_TIMEOUT_MS, callOpenAiChat } from "./openai-chat.js";

export const NAME = "openai-compatible";
const DEFAULT_LABEL = "Máy chủ tương thích OpenAI";
const MODEL_PATTERN = /^[a-zA-Z0-9._:/-]+$/;
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const MAX_LABEL_LEN = 30;

// Chỉ giữ chữ/số/dấu cách và . _ - ( ); cắt 30 ký tự; rỗng thì dùng nhãn mặc định
export function sanitizeLabel(raw) {
  const cleaned = typeof raw === "string"
    ? raw.normalize("NFC").replace(/[^\p{L}\p{N} ._()-]/gu, "").replace(/\s+/g, " ").trim().slice(0, MAX_LABEL_LEN).trim()
    : "";
  return cleaned || DEFAULT_LABEL;
}

// Trả địa chỉ đã chuẩn hóa hoặc null nếu không an toàn
export function parseCompatEndpoint(rawUrl) {
  if (typeof rawUrl !== "string" || /[?#]/.test(rawUrl)) return null;
  try {
    const url = new URL(rawUrl);
    if (url.username || url.password || url.search || url.hash) return null;
    const secure = url.protocol === "https:";
    if (!secure && !(url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname))) return null;
    return `${url.origin}${url.pathname}`;
  } catch {
    return null;
  }
}

function readConfig(env) {
  const endpoint = parseCompatEndpoint(readSetting(env?.DRAFT_OPENAI_COMPAT_URL, ""));
  const model = readSetting(env?.DRAFT_OPENAI_COMPAT_MODEL, "");
  if (!endpoint || !MODEL_PATTERN.test(model)) {
    return { ok: false, status: 503, error: "Chưa cấu hình dịch vụ soạn nháp này trên máy chủ." };
  }
  const apiKey = readSetting(env?.DRAFT_OPENAI_COMPAT_API_KEY, "");
  return { ok: true, endpoint, model, apiKey, label: sanitizeLabel(env?.DRAFT_OPENAI_COMPAT_LABEL) };
}

export function describe(env) {
  const config = readConfig(env);
  return config.ok ? { ok: true, label: config.label } : config;
}

export async function compose({
  prompt,
  images = [],
  env = process.env,
  fetchImpl = fetch,
  timeoutMs = DRAFT_TIMEOUT_MS,
  maxTokens = DRAFT_MAX_TOKENS,
} = {}) {
  const config = readConfig(env);
  if (!config.ok) return config;
  return callOpenAiChat({ config, prompt, images, fetchImpl, timeoutMs, maxTokens });
}
