// Kiểm tra header CSRF/multipart và đọc FormData có giới hạn dung lượng theo từng chunk stream.
// Xuất validateOcrRequestHeaders(request) và readBoundedMultipartFormData(request, maxBytesOrOptions).

import { OCR_MAX_CONTENT_LENGTH_BYTES } from "./constants.js";

// Tạo kết quả lỗi thống nhất gồm cả error và body để caller xử lý thuận tiện
function failRequest(status, error) {
  return { ok: false, status, error, body: { error } };
}

// Tách host từ chuỗi URL hợp lệ, trả chuỗi rỗng nếu URL sai cú pháp
function extractHostFromUrl(rawUrl) {
  try {
    return new URL(rawUrl).host.toLowerCase();
  } catch {
    return "";
  }
}

// Bước A: kiểm tra CSRF chặt, Content-Type multipart và Content-Length trước khi xác thực hoặc đọc body
export function validateOcrRequestHeaders(request) {
  const headers = request?.headers;
  const rawSecFetchSite = headers?.get?.("sec-fetch-site");
  if (rawSecFetchSite !== null && rawSecFetchSite !== undefined) {
    const secFetchSite = rawSecFetchSite.trim().toLowerCase();
    if (secFetchSite !== "same-origin" && secFetchSite !== "none") {
      return failRequest(403, "Yêu cầu bị từ chối do khác nguồn (CSRF).");
    }
  }

  const origin = headers?.get?.("origin");
  // Fail-closed: vắng cả Sec-Fetch-Site lẫn Origin thì không xác định được nguồn -> từ chối
  if ((rawSecFetchSite === null || rawSecFetchSite === undefined) && (origin === null || origin === undefined)) {
    return failRequest(403, "Yêu cầu bị từ chối do khác nguồn (CSRF).");
  }
  if (origin !== null && origin !== undefined) {
    const originHost = extractHostFromUrl(origin);
    const forwardedHost = headers?.get?.("x-forwarded-host")?.split(",")[0]?.trim();
    const rawHost = forwardedHost || headers?.get?.("host")?.trim() || "";
    const targetHost = (rawHost || extractHostFromUrl(request?.url)).toLowerCase();

    if (!originHost || !targetHost || originHost !== targetHost) {
      return failRequest(403, "Yêu cầu bị từ chối do khác nguồn (CSRF).");
    }
  }

  const contentType = headers?.get?.("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("multipart/form-data")) {
    return failRequest(400, "Yêu cầu phải gửi ở định dạng multipart/form-data.");
  }

  const rawContentLength = headers?.get?.("content-length");
  if (rawContentLength !== null && rawContentLength !== undefined) {
    const trimmedLength = rawContentLength.trim();
    const contentLength = trimmedLength === "" ? NaN : Number(trimmedLength);
    if (!Number.isFinite(contentLength) || contentLength <= 0) {
      return failRequest(400, "Dung lượng yêu cầu tải lên không hợp lệ.");
    }
    if (contentLength > OCR_MAX_CONTENT_LENGTH_BYTES) {
      return failRequest(
        400,
        "Dung lượng tải lên vượt quá giới hạn cho phép (tối đa 5MB)."
      );
    }
  }

  return { ok: true };
}

// Bước C: đọc luồng multipart theo từng chunk và hủy ngay nếu vượt maxBytes (chống DoS chunked)
export async function readBoundedMultipartFormData(
  request,
  maxBytesOrOptions = OCR_MAX_CONTENT_LENGTH_BYTES
) {
  const isOptionsObject =
    maxBytesOrOptions !== null && typeof maxBytesOrOptions === "object";
  const maxBytes = isOptionsObject
    ? (maxBytesOrOptions.maxBytes ?? OCR_MAX_CONTENT_LENGTH_BYTES)
    : maxBytesOrOptions;
  const fileField =
    isOptionsObject && typeof maxBytesOrOptions.fileField === "string" && maxBytesOrOptions.fileField
      ? maxBytesOrOptions.fileField
      : "image";
  const contentType = request?.headers?.get?.("content-type") ?? "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    return failRequest(400, "Yêu cầu phải gửi ở định dạng multipart/form-data.");
  }

  if (!request?.body || typeof request.body.getReader !== "function") {
    return failRequest(400, "Dữ liệu biểu mẫu tải lên không hợp lệ.");
  }

  const reader = request.body.getReader();
  const chunks = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (!value) {
        continue;
      }
      const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
      if (chunk.byteLength === 0) {
        continue;
      }
      totalBytes += chunk.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        return failRequest(
          400,
          "Dung lượng tải lên vượt quá giới hạn cho phép (tối đa 5MB)."
        );
      }
      chunks.push(chunk);
    }
  } catch {
    await reader.cancel().catch(() => {});
    return failRequest(400, "Dữ liệu biểu mẫu tải lên không hợp lệ.");
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Bỏ qua nếu reader đã giải phóng trước đó
    }
  }

  if (totalBytes === 0) {
    return failRequest(400, "Dữ liệu biểu mẫu tải lên đang rỗng.");
  }

  const combinedBytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combinedBytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let formData;
  try {
    formData = await new Response(combinedBytes, {
      headers: { "content-type": contentType },
    }).formData();
  } catch {
    return failRequest(400, "Dữ liệu biểu mẫu tải lên không hợp lệ.");
  }

  return {
    ok: true,
    caseId: formData.get("caseId"),
    file: formData.get(fileField),
    redactedConfirmed: formData.get("redactedConfirmed"),
    kind: formData.get("kind"),
    seq: formData.get("seq"),
    fileCount: formData.get("fileCount"),
  };
}
