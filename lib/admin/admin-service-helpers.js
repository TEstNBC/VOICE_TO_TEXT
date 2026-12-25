// Hàm thuần của admin-service: chuẩn hóa thời gian, lọc trắng DTO tài khoản và dòng nhật ký phiên (che IP, không lộ token).
// Tách khỏi admin-service.js cho gọn; admin-service.js vẫn re-export toSafeUserDto.

import { ADMIN_ROLE_LABELS } from "./constants.js";
import { maskIpAddress, summarizeUserAgent } from "./audit-memory.js";

// Chuẩn hóa thời gian về chuỗi ISO an toàn
export function toIsoTimestamp(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  if (typeof value === "string" && !Number.isNaN(Date.parse(value))) return new Date(value).toISOString();
  return null;
}

// Lọc trắng DTO tài khoản để bảo đảm không bao giờ lọt password hay token ra ngoài
export function toSafeUserDto(row, actorId, activeSessionCount = 0) {
  const role = row?.role === "admin" ? "admin" : "doctor";
  return {
    id: String(row?.id ?? ""),
    name: String(row?.name ?? ""),
    email: String(row?.email ?? ""),
    role,
    roleLabel: ADMIN_ROLE_LABELS[role] ?? "Bác sĩ",
    emailVerified: Boolean(row?.emailVerified),
    createdAt: toIsoTimestamp(row?.createdAt),
    activeSessionCount: Number.isFinite(activeSessionCount) ? activeSessionCount : 0,
    isCurrentUser: Boolean(actorId && row?.id === actorId),
  };
}

// Chuyển một bản ghi phiên đăng nhập sang dòng nhật ký an toàn (che IP, loại bỏ hoàn toàn token)
export function toSafeSessionLog(item, userById, nowMs) {
  const owner = userById.get(item?.userId);
  const expiresMs = item?.expiresAt ? Date.parse(String(item.expiresAt)) : 0;
  const isActive = Number.isFinite(expiresMs) && expiresMs > nowMs;
  return {
    id: `sess_${String(item?.id ?? "")}`,
    category: "session",
    action: isActive ? "Phiên đăng nhập đang hoạt động" : "Phiên đăng nhập đã hết hạn",
    actorEmail: owner?.email ? String(owner.email) : "Tài khoản nội bộ",
    actorRole: owner?.role === "admin" ? "admin" : "doctor",
    targetLabel: summarizeUserAgent(item?.userAgent),
    detail: `IP ${maskIpAddress(item?.ipAddress)}`,
    tone: isActive ? "ok" : "info",
    createdAt: toIsoTimestamp(item?.createdAt) ?? new Date(nowMs).toISOString(),
  };
}