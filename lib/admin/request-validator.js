// Kiểm tra quyền admin, chống CSRF, đọc JSON giới hạn 16KB và kiểm tra payload cho /api/admin/**.
// Tuyệt đối không phản chiếu mật khẩu vào thông báo lỗi.

import { canAccessAdmin } from "../permissions.js";
import { ADMIN_ALLOWED_ROLES, ADMIN_MAX_BODY_BYTES } from "./constants.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONTROL_CHARS_PATTERN = /[\u0000-\u001F\u007F]/g;

// Tạo kết quả lỗi thống nhất kèm HTTP status
function fail(status, error) {
  return { ok: false, status, error };
}

// Tách host (chữ thường) từ một chuỗi URL hợp lệ; trả rỗng nếu URL sai định dạng
function extractHostFromUrl(rawUrl) {
  try {
    return new URL(rawUrl).host.toLowerCase();
  } catch {
    return "";
  }
}

// Kiểm tra đối tượng thuần (plain object), loại trừ null và mảng
function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

// Kiểm tra đăng nhập và quyền quản trị (401 chưa đăng nhập, 403 không phải admin)
export function checkAdminAuth(user) {
  if (!user) return fail(401, "Vui lòng đăng nhập để tiếp tục.");
  if (!canAccessAdmin(user)) {
    return fail(403, "Tài khoản bác sĩ không có quyền truy cập khu vực quản trị (/admin).");
  }
  return { ok: true };
}

// Chặn request khác nguồn (CSRF), sai Content-Type hoặc Content-Length vượt maxBytes (mặc định 16KB; /api/ghi-chu-viet-tay dùng chung với giới hạn lớn hơn)
export function validateAdminMutationHeaders(request, maxBytes = ADMIN_MAX_BODY_BYTES) {
  const headers = request?.headers;
  const secFetchSite = headers?.get?.("sec-fetch-site")?.trim().toLowerCase();
  // Header có mặt thì chỉ nhận same-origin hoặc none (same-site, cross-site đều bị chặn)
  if (secFetchSite !== undefined && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return fail(403, "Yêu cầu bị từ chối do khác nguồn (CSRF).");
  }

  const origin = headers?.get?.("origin");
  // Fail-closed: vắng cả Sec-Fetch-Site lẫn Origin thì không xác định được nguồn -> từ chối
  if ((secFetchSite === undefined || secFetchSite === "") && (origin === null || origin === undefined)) {
    return fail(403, "Yêu cầu bị từ chối do khác nguồn (CSRF).");
  }
  if (origin !== null && origin !== undefined) {
    const originHost = extractHostFromUrl(origin);
    const forwardedHost = headers?.get?.("x-forwarded-host")?.split(",")[0]?.trim();
    const rawHost = forwardedHost || headers?.get?.("host")?.trim() || "";
    const targetHost = (rawHost || extractHostFromUrl(request?.url)).toLowerCase();
    if (!originHost || !targetHost || originHost !== targetHost) {
      return fail(403, "Yêu cầu bị từ chối do khác nguồn (CSRF).");
    }
  }

  const contentType = headers?.get?.("content-type")?.trim().toLowerCase() ?? "";
  if (!contentType.startsWith("application/json")) {
    return fail(415, "Chỉ hỗ trợ định dạng dữ liệu application/json.");
  }

  const rawLength = headers?.get?.("content-length");
  if (rawLength !== null && rawLength !== undefined && String(rawLength).trim() !== "") {
    const trimmedLength = String(rawLength).trim();
    if (!/^\d+$/.test(trimmedLength)) return fail(400, "Header Content-Length không hợp lệ.");
    if (Number(trimmedLength) > maxBytes) return fail(413, `Dữ liệu gửi lên vượt quá giới hạn ${Math.round(maxBytes / 1024)}KB.`);
  }
  return { ok: true };
}

// Đọc thân JSON theo từng chunk giới hạn dung lượng để tránh quá tải bộ nhớ
export async function readBoundedAdminJsonBody(request, maxBytes = ADMIN_MAX_BODY_BYTES) {
  let rawText = "";
  try {
    if (request?.body && typeof request.body.getReader === "function") {
      const reader = request.body.getReader();
      const chunks = [];
      let totalBytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
        totalBytes += chunk.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {});
          return fail(413, `Dữ liệu gửi lên vượt quá giới hạn ${Math.round(maxBytes / 1024)}KB.`);
        }
        chunks.push(chunk);
      }
      const merged = new Uint8Array(totalBytes);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      rawText = new TextDecoder("utf-8").decode(merged);
    } else if (typeof request?.text === "function") {
      rawText = await request.text();
      if (new TextEncoder().encode(rawText).byteLength > maxBytes) {
        return fail(413, `Dữ liệu gửi lên vượt quá giới hạn ${Math.round(maxBytes / 1024)}KB.`);
      }
    } else {
      return fail(400, "Dữ liệu JSON không hợp lệ.");
    }
  } catch {
    return fail(400, "Không thể đọc dữ liệu gửi lên.");
  }

  try {
    const parsed = JSON.parse(rawText);
    return isPlainObject(parsed) ? { ok: true, body: parsed } : fail(400, "Dữ liệu JSON không hợp lệ.");
  } catch {
    return fail(400, "Dữ liệu JSON không hợp lệ.");
  }
}

// Chuẩn hóa và kiểm tra dữ liệu tạo tài khoản mới (không trim mật khẩu, không lộ mật khẩu trong lỗi)
export function validateCreateUserPayload(body) {
  if (!isPlainObject(body)) return fail(400, "Dữ liệu tạo tài khoản không hợp lệ.");
  const name = typeof body.name === "string" ? body.name.replace(CONTROL_CHARS_PATTERN, "").trim() : "";
  if (name.length < 2 || name.length > 80) return fail(400, "Họ tên phải dài từ 2 đến 80 ký tự.");

  const email = typeof body.email === "string"
    ? body.email.replace(CONTROL_CHARS_PATTERN, "").trim().toLowerCase()
    : "";
  if (email.length < 5 || email.length > 120 || !EMAIL_PATTERN.test(email)) {
    return fail(400, "Địa chỉ email không đúng định dạng.");
  }
  const password = typeof body.password === "string" ? body.password : "";
  if (password.length < 8 || password.length > 128) {
    return fail(400, "Mật khẩu khởi tạo phải dài từ 8 đến 128 ký tự.");
  }
  const role = typeof body.role === "string" ? body.role.trim() : "";
  if (!ADMIN_ALLOWED_ROLES.includes(role)) {
    return fail(400, "Vai trò chỉ chấp nhận Bác sĩ hoặc Quản trị viên.");
  }
  return { ok: true, value: { name, email, password, role } };
}

// Kiểm tra dữ liệu cập nhật vai trò hoặc thu hồi phiên, chặn tự tác động lên chính mình
export function validatePatchUserPayload(body, actorUserId) {
  if (!isPlainObject(body)) return fail(400, "Dữ liệu cập nhật tài khoản không hợp lệ.");
  const targetUserId = typeof body.targetUserId === "string" ? body.targetUserId.trim() : "";
  if (targetUserId.length < 1 || targetUserId.length > 120) {
    return fail(400, "Mã tài khoản mục tiêu không hợp lệ.");
  }
  const action = typeof body.action === "string" ? body.action.trim() : "";
  if (action !== "set_role" && action !== "revoke_sessions") {
    return fail(400, "Thao tác cập nhật không được hỗ trợ.");
  }
  if (actorUserId && targetUserId === actorUserId) {
    return fail(400, "Không thể tự thay đổi vai trò hoặc tự thu hồi phiên của chính tài khoản đang đăng nhập.");
  }
  if (action === "set_role") {
    const role = typeof body.role === "string" ? body.role.trim() : "";
    if (!ADMIN_ALLOWED_ROLES.includes(role)) {
      return fail(400, "Vai trò chỉ chấp nhận Bác sĩ hoặc Quản trị viên.");
    }
    return { ok: true, value: { targetUserId, action, role } };
  }
  return { ok: true, value: { targetUserId, action } };
}
