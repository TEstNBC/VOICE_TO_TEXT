// T119: cấu hình dùng chung cho nhà cung cấp "openai-compatible" ở đọc chữ viết tay (ocr), đọc phiếu xét nghiệm (lab)
// và gộp hồ sơ/lọc triệu chứng (merge). Máy chủ bất kỳ nói chuẩn OpenAI Chat Completions; cấu hình chỉ ở .env, không từ trình duyệt.
// OPENAI_COMPAT_URL (địa chỉ đầy đủ tới .../chat/completions), OPENAI_COMPAT_API_KEY (tùy chọn, không có thì không gửi header),
// OPENAI_COMPAT_MODEL (bắt buộc, hoặc riêng từng việc: OCR_/LAB_/MERGE_OPENAI_COMPAT_MODEL vì model đọc ảnh khác model chỉ đọc chữ).
// Địa chỉ: https; http chỉ cho loopback; cấm tài khoản/mật khẩu, hash, query; không theo chuyển hướng (xem parseCompatEndpoint).

import { callOpenAiChat } from "../draft-providers/adapters/openai-chat.js";
import { parseCompatEndpoint } from "../draft-providers/adapters/openai-compatible.js";
import { readSetting } from "../ocr/providers/fpt-llm.js";

export const OPENAI_COMPAT_NAME = "openai-compatible";
export const OPENAI_COMPAT_SCOPES = ["ocr", "lab", "merge"];
const MODEL_PATTERN = /^[a-zA-Z0-9._:/-]+$/;

// scope = "ocr" | "lab" | "merge"; trả { ok:true, config:{ endpoint, model, apiKey } } hoặc { ok:false, status:503, error }
// Lỗi chỉ là câu cố định, không lộ tên biến hay giá trị cấu hình
export function readOpenAiCompatConfig(env, scope, failMessage) {
  const safeEnv = env ?? {};
  const fail = { ok: false, status: 503, error: failMessage || "Chưa cấu hình dịch vụ AI này trên máy chủ." };
  if (!OPENAI_COMPAT_SCOPES.includes(scope)) return fail;
  const endpoint = parseCompatEndpoint(readSetting(safeEnv.OPENAI_COMPAT_URL, ""));
  const model =
    readSetting(safeEnv[`${scope.toUpperCase()}_OPENAI_COMPAT_MODEL`], "") ||
    readSetting(safeEnv.OPENAI_COMPAT_MODEL, "");
  if (!endpoint || !MODEL_PATTERN.test(model)) return fail;
  return { ok: true, config: { endpoint, model, apiKey: readSetting(safeEnv.OPENAI_COMPAT_API_KEY, "") } };
}

// Gọi một lượt chat; images = [{ mime, bytes }]; trả { ok:true, text, truncated } | { ok:false, status:502, reason }
export function callOpenAiCompat({ config, prompt, system = "", images = [], fetchImpl = fetch, timeoutMs, maxTokens }) {
  return callOpenAiChat({ config, prompt, system, images, fetchImpl, timeoutMs, maxTokens });
}
