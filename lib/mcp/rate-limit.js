// Giới hạn số lần gọi công cụ MCP của mỗi bác sĩ: 60 lần / 10 phút (cửa sổ trượt, lưu trong RAM tiến trình).
// Cùng kiểu lib/admin/create-rate-limit.js; khoá là mã tài khoản, không lưu nội dung hay token.

export const MCP_RATE_WINDOW_MS = 10 * 60 * 1000;
export const MCP_RATE_MAX_CALLS = 60;

// Lấy hoặc khởi tạo bảng đếm dùng chung trên globalThis (giữ qua hot-reload khi chạy dev)
function getCallStore() {
  if (!(globalThis.__troLyBacSiMcpCalls instanceof Map)) {
    globalThis.__troLyBacSiMcpCalls = new Map();
  }
  return globalThis.__troLyBacSiMcpCalls;
}

// Ghi nhận một lần gọi; trả ok=false kèm số giây phải chờ nếu đã đủ 60 lần trong 10 phút gần nhất
export function checkMcpRateLimit(userId, nowMs = Date.now()) {
  const key = typeof userId === "string" && userId ? userId : "unknown";
  const store = getCallStore();
  const recent = (store.get(key) ?? []).filter((time) => nowMs - time < MCP_RATE_WINDOW_MS);

  if (recent.length >= MCP_RATE_MAX_CALLS) {
    store.set(key, recent);
    const retryAfterSeconds = Math.max(1, Math.ceil((recent[0] + MCP_RATE_WINDOW_MS - nowMs) / 1000));
    return { ok: false, retryAfterSeconds };
  }

  recent.push(nowMs);
  store.set(key, recent);
  return { ok: true };
}

// Xoá toàn bộ bộ đếm (chỉ dùng trong unit test để cô lập dữ liệu)
export function clearMcpRateLimitForTest() {
  globalThis.__troLyBacSiMcpCalls = new Map();
}
