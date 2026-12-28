// Tách scope từ claim `scope` của access token: chỉ giữ 2 scope của connector (hsba:doc, hsba:ghi-nhap).
// offline_access và mọi scope lạ đều bị loại để công cụ không bao giờ nhận quyền ngoài danh sách.

import { MCP_SCOPES } from "../oauth/config.js";

export const CONNECTOR_SCOPES = MCP_SCOPES.filter((scope) => scope !== "offline_access");

// claims.scope là chuỗi cách nhau bằng khoảng trắng (RFC 6749); kiểu khác coi như không có scope
export function parseScopes(rawScope) {
  const granted = typeof rawScope === "string" ? rawScope.split(/\s+/) : [];
  return CONNECTOR_SCOPES.filter((scope) => granted.includes(scope));
}
