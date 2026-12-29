// T116: sổ đăng ký nhà cung cấp soạn nháp. DRAFT_PROVIDERS (env, phía máy chủ) là DANH SÁCH CHO PHÉP: chỉ nhà nào được
// liệt kê mới gọi được, tên lạ bị bỏ. Không có đường nào để trình duyệt tự chọn địa chỉ/model/khóa: chỉ chọn theo tên.

import * as claude from "./adapters/claude.js";
import * as fptLlm from "./adapters/fpt-llm.js";
import * as gemini from "./adapters/gemini.js";
import * as openaiCompatible from "./adapters/openai-compatible.js";

const ADAPTERS = [fptLlm, openaiCompatible, gemini, claude];
export const DRAFT_PROVIDER_NAMES = ADAPTERS.map((adapter) => adapter.NAME);
export const ERR_BAD_PROVIDER = "Nhà cung cấp soạn nháp không hợp lệ hoặc chưa được bật.";

// Danh sách tên đã bật theo thứ tự ghi trong env, bỏ trùng và tên lạ; FPT_DRAFT_ENABLED=true (cũ) vẫn bật fpt-llm
export function parseEnabledDraftProviders(env = process.env) {
  const raw = typeof env?.DRAFT_PROVIDERS === "string" ? env.DRAFT_PROVIDERS : "";
  const names = [];
  for (const item of raw.split(",")) {
    const name = item.trim().toLowerCase();
    if (DRAFT_PROVIDER_NAMES.includes(name) && !names.includes(name)) names.push(name);
  }
  const legacy = String(env?.FPT_DRAFT_ENABLED ?? "").trim().toLowerCase() === "true";
  if (legacy && !names.includes("fpt-llm")) names.push("fpt-llm");
  return names;
}

const findAdapter = (name) => ADAPTERS.find((adapter) => adapter.NAME === name);

// Cho giao diện: [{ name, label }] của nhà đã bật VÀ cấu hình dùng được; không chứa khóa/địa chỉ/model
export function listAvailableDraftProviders(env = process.env) {
  const list = [];
  for (const name of parseEnabledDraftProviders(env)) {
    const info = findAdapter(name).describe(env);
    if (info.ok) list.push({ name, label: info.label });
  }
  return list;
}

// Tên không hợp lệ hoặc chưa bật: 400 (cùng một câu, không lộ nhà nào đã bật); bật mà thiếu/ sai cấu hình: 503
export function resolveDraftProvider(name, env = process.env) {
  if (typeof name !== "string" || !parseEnabledDraftProviders(env).includes(name)) {
    return { ok: false, status: 400, error: ERR_BAD_PROVIDER };
  }
  const adapter = findAdapter(name);
  const info = adapter.describe(env);
  if (!info.ok) return { ok: false, status: 503, error: info.error };
  return { ok: true, name, label: info.label, compose: adapter.compose };
}
