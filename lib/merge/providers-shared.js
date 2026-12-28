// Hàm dùng chung cho các adapter gộp hồ sơ AI (Claude và Gemini) ở server.
// Đọc khóa API từ biến môi trường server và chuẩn hóa lỗi 502 khi upstream gặp sự cố.

import { describeUpstreamError } from "../ai/upstream-error.js";

// Đọc khóa API từ biến môi trường server, trả 503 chung chung nếu thiếu (không lộ tên biến)
export function readMergeApiKey(env, envKeyName) {
  const apiKey = typeof env?.[envKeyName] === "string" ? env[envKeyName].trim() : "";
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error: "Chưa cấu hình khóa dịch vụ gộp hồ sơ trên máy chủ.",
    };
  }
  return { ok: true, apiKey };
}

// Trả về lỗi 502 kèm mã lý do chuẩn khi upstream gặp sự cố, không bao giờ làm lộ khóa gốc
export function mergeUpstreamError(reason = "unknown") {
  return { ok: false, status: 502, error: describeUpstreamError("Dịch vụ gộp hồ sơ", reason), reason };
}
