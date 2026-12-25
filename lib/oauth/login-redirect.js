// Tiện ích kiểm tra tham số OAuth và địa chỉ chuyển trang sau đăng nhập.
// Chỉ cho phép đường dẫn tương đối an toàn hoặc giao thức https: để tránh lỗi chuyển hướng mở (open redirect).

const LOCAL_HOSTS = ["localhost", "127.0.0.1"];

// Trang đang chạy trên máy thử (localhost) thì mới cho chuyển về http://localhost (MCP Inspector)
export function pageAllowsLocalHttp(hostname) {
  return LOCAL_HOSTS.includes(String(hostname ?? ""));
}

// Liên kết OAuth đã ký chỉ sống 10 phút; quá hạn thì máy chủ trả 400 invalid_signature trước cả bước kiểm mật khẩu
export function isExpiredOAuthLink(status, data) {
  return status === 400 && data?.error === "invalid_signature";
}

// Trích nguyên chuỗi query (bỏ dấu "?") khi URL hiện tại có chữ ký OAuth `sig=`
export function extractOAuthQuery(search) {
  if (typeof search !== "string" || !search.startsWith("?")) {
    return "";
  }
  const rawQuery = search.slice(1);
  if (!rawQuery) {
    return "";
  }
  const params = new URLSearchParams(rawQuery);
  return params.get("sig") ? rawQuery : "";
}

// Chỉ chấp nhận đường dẫn tương đối an toàn ("/...", không phải "//..." hay "/\...") hoặc URL "https:"
// (riêng máy thử localhost/127.0.0.1 được dùng "http:" để MCP Inspector nhận lại mã cấp quyền)
export function isSafePostLoginUrl(url, { allowLocalHttp = false } = {}) {
  if (
    typeof url !== "string" ||
    url.length === 0 ||
    url !== url.trim() ||
    /[\u0000-\u001f]/.test(url)
  ) {
    return false;
  }
  if (url.startsWith("/")) {
    return !url.startsWith("//") && !url.startsWith("/\\");
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:") return true;
    return allowLocalHttp && parsed.protocol === "http:" && LOCAL_HOSTS.includes(parsed.hostname);
  } catch {
    return false;
  }
}

// Quyết định địa chỉ chuyển trang sau khi đăng nhập thành công; mặc định về "/"
export function resolvePostLoginUrl(data, sentOAuthQuery, options = {}) {
  if (!sentOAuthQuery || !data || data.redirect !== true) {
    return "/";
  }
  return isSafePostLoginUrl(data.url, options) ? data.url : "/";
}
