// Bộ điều phối chọn adapter đọc chữ viết tay theo biến môi trường OCR_PROVIDER (mặc định claude).
// Xuất resolveOcrProvider(env).

import { OCR_PROVIDERS } from "../constants.js";
import { recognizeWithClaude } from "./claude.js";
import { recognizeWithFpt } from "./fpt.js";
import { recognizeWithFptLlm } from "./fpt-llm.js";
import { recognizeWithGemini } from "./gemini.js";
import { recognizeWithOpenAiCompat } from "./openai-compatible.js";

const PROVIDER_ADAPTERS = {
  claude: recognizeWithClaude,
  gemini: recognizeWithGemini,
  fpt: recognizeWithFpt,
  "fpt-llm": recognizeWithFptLlm,
  "openai-compatible": recognizeWithOpenAiCompat,
};

// Xác định nhà cung cấp OCR hợp lệ từ cấu hình server và trả về adapter tương ứng
export function resolveOcrProvider(env = process.env) {
  const raw =
    String(env?.OCR_PROVIDER ?? "claude")
      .trim()
      .toLowerCase() || "claude";

  if (!OCR_PROVIDERS.includes(raw) || !Object.hasOwn(PROVIDER_ADAPTERS, raw)) {
    return {
      ok: false,
      status: 503,
      error: "Cấu hình nhà cung cấp đọc chữ viết tay không hợp lệ.",
    };
  }

  return {
    ok: true,
    providerName: raw,
    adapter: PROVIDER_ADAPTERS[raw],
  };
}
