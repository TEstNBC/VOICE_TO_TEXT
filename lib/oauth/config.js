// Cấu hình dùng chung cho máy chủ OAuth 2.1 phục vụ connector Claude (MCP).

export const MCP_SCOPES = ["hsba:doc", "hsba:ghi-nhap", "offline_access"];

// Nhãn tiếng Việt hiển thị trên trang đồng ý cấp quyền (/oauth/dong-y)
export const SCOPE_LABELS = {
  "hsba:doc": "Đọc nguồn ca khám đã lưu tạm của chính bạn (ghi chú, phiếu xét nghiệm, lời thoại)",
  "hsba:ghi-nhap": "Ghi bản nháp hồ sơ bệnh án chờ bạn duyệt cho ca khám của chính bạn",
  offline_access: "Duy trì kết nối với Claude (cấp refresh token, tối đa 30 ngày)",
};

// Chỉ chấp nhận client CIMD phát hành từ origin chính thức của Claude
export const CIMD_ALLOWED_ORIGINS = ["https://claude.ai"];

// Thời hạn token: access token 15 phút (900s), refresh token 30 ngày (2.592.000s)
export const ACCESS_TOKEN_SECONDS = 900;
export const REFRESH_TOKEN_SECONDS = 2592000;

// Dựng định danh tài nguyên MCP chuẩn (<BASE>/api/mcp), bỏ dấu '/' thừa ở cuối baseUrl
export function getMcpResource(baseUrl) {
  const cleanBase = String(baseUrl ?? "").trim().replace(/\/+$/, "");
  return `${cleanBase}/api/mcp`;
}

// Kiểm tra URL client_id CIMD có thuộc danh sách origin được phép hay không
export function isAllowedCimdUrl(clientIdUrl) {
  if (typeof clientIdUrl !== "string" || !clientIdUrl.trim()) {
    return false;
  }
  try {
    const parsed = new URL(clientIdUrl);
    return CIMD_ALLOWED_ORIGINS.includes(parsed.origin);
  } catch {
    return false;
  }
}
