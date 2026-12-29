// Nghiệp vụ kiểm tra request CSRF/JSON, phân quyền theo ca khám và xin khóa tạm Soniox ở server.
// Xuất validateSonioxKeyRequest(request) và issueSonioxKey({ user, caseId, env, fetchImpl }).

import { getCaseForUser } from "../cases.js";
import {
  SONIOX_TEMP_KEY_TTL_SECONDS,
  SONIOX_TEMP_KEY_URL,
} from "./constants.js";
import { readBoundedJsonObject } from "./bounded-json.js";

const TEMP_KEY_TIMEOUT_MS = 8000;
const TEMP_KEY_ERROR_MESSAGE =
  "Không xin được khóa kết nối tạm thời tới dịch vụ giọng nói.";

// Lấy host từ chuỗi URL hợp lệ, trả về chuỗi rỗng nếu URL không parse được
function extractHostFromUrl(rawUrl) {
  try {
    return new URL(rawUrl).host.toLowerCase();
  } catch {
    return "";
  }
}

// Kiểm tra nguồn gốc yêu cầu (chống CSRF) và phân tích JSON body chặt chẽ
export async function validateSonioxKeyRequest(request) {
  const headers = request?.headers;
  const secFetchSite = headers?.get?.("sec-fetch-site")?.trim().toLowerCase();
  // Header có mặt thì chỉ nhận same-origin hoặc none (same-site, cross-site đều bị chặn)
  if (secFetchSite !== undefined && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return {
      ok: false,
      status: 403,
      body: { error: "Yêu cầu bị từ chối do khác nguồn (CSRF)." },
    };
  }

  const origin = headers?.get?.("origin");
  // Fail-closed: vắng cả Sec-Fetch-Site lẫn Origin thì không xác định được nguồn -> từ chối
  if ((secFetchSite === undefined || secFetchSite === "") && (origin === null || origin === undefined)) {
    return {
      ok: false,
      status: 403,
      body: { error: "Yêu cầu bị từ chối do khác nguồn (CSRF)." },
    };
  }
  if (origin !== null && origin !== undefined) {
    const originHost = extractHostFromUrl(origin);
    const forwardedHost = headers?.get?.("x-forwarded-host")?.split(",")[0]?.trim();
    const rawHost = forwardedHost || headers?.get?.("host")?.trim() || "";
    const targetHost = (rawHost || extractHostFromUrl(request?.url)).toLowerCase();

    if (!originHost || !targetHost || originHost !== targetHost) {
      return {
        ok: false,
        status: 403,
        body: { error: "Yêu cầu bị từ chối do khác nguồn (CSRF)." },
      };
    }
  }

  const contentType = headers?.get?.("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json")) {
    return {
      ok: false,
      status: 415,
      body: { error: "Chỉ hỗ trợ định dạng dữ liệu application/json." },
    };
  }

  // Đọc JSON theo từng chunk và giới hạn 16KB thay vì request.json() không giới hạn
  return readBoundedJsonObject(request);
}

// Kiểm tra người dùng đã đăng nhập với mã tài khoản hợp lệ hay chưa
function hasValidUser(user) {
  return (
    Boolean(user) &&
    typeof user === "object" &&
    typeof user.id === "string" &&
    user.id.trim() !== ""
  );
}

// Kiểm tra quyền bác sĩ theo ca khám và cấp khóa tạm Soniox (hoặc trả chế độ Demo khi DEMO_MODE=true)
export async function issueSonioxKey({
  user,
  caseId,
  env = process.env,
  fetchImpl = fetch,
} = {}) {
  if (!hasValidUser(user)) {
    return { status: 401, body: { error: "Chưa đăng nhập." } };
  }

  if (user.role !== "doctor") {
    return {
      status: 403,
      body: { error: "Tài khoản này không có quyền ghi âm khám bệnh." },
    };
  }

  if (typeof caseId !== "string" || !caseId.trim()) {
    return { status: 400, body: { error: "Mã ca khám không hợp lệ." } };
  }

  // Bắt buộc kiểm tra quyền sở hữu ca khám qua hàm dùng chung getCaseForUser -> canViewCase
  const caseCheck = getCaseForUser(user, caseId.trim());
  if (caseCheck.status !== 200) {
    return { status: caseCheck.status, body: caseCheck.body };
  }

  const safeEnv = env ?? {};
  const isDemoMode =
    String(safeEnv.DEMO_MODE ?? "")
      .trim()
      .toLowerCase() === "true";

  // Chế độ Demo trả về ngay, không gọi mạng ra ngoài và không phát hành bất kỳ khóa nào
  if (isDemoMode) {
    return {
      status: 200,
      body: { mode: "demo" },
    };
  }

  const apiKey =
    typeof safeEnv.SONIOX_API_KEY === "string"
      ? safeEnv.SONIOX_API_KEY.trim()
      : "";

  if (!apiKey) {
    return {
      status: 503,
      body: {
        error: "Chưa cấu hình dịch vụ nhận dạng giọng nói trên máy chủ.",
      },
    };
  }

  // Gọi Soniox API bằng khóa gốc ở server để đổi lấy khóa tạm ngắn hạn cho trình duyệt
  try {
    const response = await fetchImpl(SONIOX_TEMP_KEY_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usage_type: "transcribe_websocket",
        expires_in_seconds: SONIOX_TEMP_KEY_TTL_SECONDS,
      }),
      redirect: "error",
      signal: AbortSignal.timeout(TEMP_KEY_TIMEOUT_MS),
    });

    if (!response || !response.ok) {
      return {
        status: 502,
        body: { error: TEMP_KEY_ERROR_MESSAGE },
      };
    }

    const data = await response.json();
    const temporaryApiKey =
      typeof data?.api_key === "string" ? data.api_key.trim() : "";

    if (!temporaryApiKey) {
      return {
        status: 502,
        body: { error: TEMP_KEY_ERROR_MESSAGE },
      };
    }

    return {
      status: 200,
      body: {
        mode: "live",
        temporaryApiKey,
        expiresAt: data.expires_at ?? null,
      },
    };
  } catch {
    return {
      status: 502,
      body: { error: TEMP_KEY_ERROR_MESSAGE },
    };
  }
}
