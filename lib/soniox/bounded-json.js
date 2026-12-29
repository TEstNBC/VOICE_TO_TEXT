// Đọc JSON object từ request theo từng chunk và giới hạn dung lượng (mặc định 16KB) để chống body lớn.
// Kiểm Content-Length trước khi đọc; kiểm tiếp tổng byte thật để chặn cả body chunked khai man.

export const SONIOX_KEY_MAX_BODY_BYTES = 16 * 1024;

const INVALID_RESULT = { ok: false, status: 400, body: { error: "Dữ liệu yêu cầu không hợp lệ." } };
const TOO_LARGE_RESULT = { ok: false, status: 413, body: { error: "Dữ liệu yêu cầu vượt quá giới hạn cho phép." } };

export async function readBoundedJsonObject(request, maxBytes = SONIOX_KEY_MAX_BODY_BYTES) {
  const rawLength = request?.headers?.get?.("content-length");
  if (rawLength !== null && rawLength !== undefined && rawLength.trim() !== "") {
    const trimmed = rawLength.trim();
    if (!/^\d+$/.test(trimmed)) return INVALID_RESULT;
    if (Number(trimmed) > maxBytes) return TOO_LARGE_RESULT;
  }

  let rawText;
  try {
    if (request?.body && typeof request.body.getReader === "function") {
      const reader = request.body.getReader();
      const chunks = [];
      let totalBytes = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value) continue;
          const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
          totalBytes += chunk.byteLength;
          if (totalBytes > maxBytes) {
            await reader.cancel().catch(() => {});
            return TOO_LARGE_RESULT;
          }
          chunks.push(chunk);
        }
      } finally {
        try { reader.releaseLock(); } catch { /* Bỏ qua nếu reader đã giải phóng */ }
      }
      // Ghép byte thô rồi mới giải mã UTF-8 để không hỏng ký tự tiếng Việt nằm giữa 2 chunk
      const merged = new Uint8Array(totalBytes);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      rawText = new TextDecoder("utf-8", { fatal: true }).decode(merged);
    } else if (typeof request?.text === "function") {
      rawText = await request.text();
      if (new TextEncoder().encode(rawText).byteLength > maxBytes) return TOO_LARGE_RESULT;
    } else {
      return INVALID_RESULT;
    }

    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return INVALID_RESULT;
    return { ok: true, body: parsed };
  } catch {
    return INVALID_RESULT;
  }
}
