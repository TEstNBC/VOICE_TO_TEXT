// Đọc multipart của /api/agent-runs: field payload (JSON <= 128KB) + tối đa 1 ảnh viết tay + 1 tệp phiếu xét nghiệm.
// Tệp chỉ nằm trong bộ nhớ, không lưu xuống đĩa, không log nội dung.

import { MERGE_MAX_BODY_BYTES } from "../merge/constants.js";
import { readBoundedJsonBody } from "../merge/request-validator.js";

export const AGENT_RUN_MAX_MULTIPART_BYTES = 11 * 1024 * 1024;

function fail(error) {
  return { ok: false, status: 400, body: { error } };
}

// Đọc stream theo từng chunk và hủy ngay khi vượt giới hạn (chống DoS chunked)
async function readBoundedBytes(request, maxBytes) {
  const reader = request?.body?.getReader?.();
  if (!reader) return null;
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } catch {
    await reader.cancel().catch(() => {});
    return null;
  }
  return new Blob(chunks);
}

// Chỉ nhận File/Blob có dữ liệu; chuỗi hoặc tệp rỗng coi như không gửi
function toFile(value) {
  return value && typeof value === "object" && value.size > 0 ? value : undefined;
}

export async function readAgentRunForm(request, maxBytes = AGENT_RUN_MAX_MULTIPART_BYTES) {
  const bytes = await readBoundedBytes(request, maxBytes);
  if (!bytes) return fail("Dữ liệu tải lên không hợp lệ hoặc vượt quá dung lượng cho phép.");

  let form;
  try {
    const contentType = request.headers.get("content-type");
    form = await new Response(bytes, { headers: { "content-type": contentType } }).formData();
  } catch {
    return fail("Dữ liệu biểu mẫu tải lên không hợp lệ.");
  }

  const payload = form.get("payload");
  if (typeof payload !== "string") return fail("Thiếu dữ liệu gộp hồ sơ.");

  // Dùng lại đúng bộ đọc JSON cũ để giữ giới hạn 128KB và thông báo lỗi
  const parsed = await readBoundedJsonBody(new Response(payload), MERGE_MAX_BODY_BYTES);
  if (!parsed.ok) return parsed;

  return {
    ok: true,
    body: parsed.body,
    files: {
      handwritingImage: toFile(form.get("handwritingImage")),
      labFile: toFile(form.get("labFile")),
      redactedConfirmed: form.get("redactedConfirmed"),
      labFileCount: form.get("labFileCount"),
    },
  };
}
