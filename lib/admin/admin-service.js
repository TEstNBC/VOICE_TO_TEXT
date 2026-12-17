// Tầng nghiệp vụ khu quản trị (/admin): kiểm quyền trước mọi truy vấn, lọc trắng DTO và ghi nhật ký an toàn.
// Hỗ trợ truyền deps giả lập trong unit test để không phụ thuộc PostgreSQL khi chạy node --test.

import { ADMIN_PERMISSION_MATRIX, ADMIN_ROLE_LABELS } from "./constants.js";
import { checkAdminAuth, validateCreateUserPayload, validatePatchUserPayload } from "./request-validator.js";
import { checkCreateAccountRateLimit } from "./create-rate-limit.js";
import { listAdminAuditEvents, maskIpAddress, recordAdminAuditEvent, summarizeUserAgent } from "./audit-memory.js";
import { loadMergedAdminAccessLogs } from "./audit-merge.js";

const DB_ERROR_MESSAGE =
  "Không thể kết nối cơ sở dữ liệu tài khoản. Vui lòng kiểm tra PostgreSQL.";

// Gọi hàm truy vấn DB từ deps giả lập hoặc tải lười admin-queries.js, chuẩn hóa lỗi kết nối về 503
async function callQueryDep(deps, name, arg) {
  try {
    const fn = typeof deps?.[name] === "function" ? deps[name] : (await import("./admin-queries.js"))[name];
    return { ok: true, data: await fn(arg) };
  } catch {
    return { ok: false, response: { status: 503, body: { error: DB_ERROR_MESSAGE } } };
  }
}

// Kiểm tra quyền quản trị trước tiên; nếu là 403 thì ghi cảnh báo vào bộ đệm nhật ký
function guardAdminAccess(actor, targetLabel) {
  const authCheck = checkAdminAuth(actor);
  if (authCheck.ok) return null;
  if (authCheck.status === 403) {
    recordAdminAuditEvent({
      action: "Chặn truy cập khu quản trị (/admin)",
      actorEmail: typeof actor?.email === "string" ? actor.email : String(actor?.id ?? "Không rõ"),
      targetLabel,
      detail: "Tài khoản không có quyền Quản trị viên (HTTP 403)",
      tone: "alert",
    });
  }
  return { status: authCheck.status, body: { error: authCheck.error } };
}

// Chuẩn hóa thời gian về chuỗi ISO an toàn
function toIsoTimestamp(value) {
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
function toSafeSessionLog(item, userById, nowMs) {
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

// Tải tổng quan khu quản trị: thống kê, danh sách tài khoản, ma trận quyền và nhật ký truy cập
export async function getAdminOverviewForUser({ actor, deps } = {}) {
  const denied = guardAdminAccess(actor, "/api/admin/overview");
  if (denied) return denied;

  const queryRes = await callQueryDep(deps, "queryAdminUsersAndSessions");
  if (!queryRes.ok) return queryRes.response;

  const nowMs = Date.now();
  const rawUsers = Array.isArray(queryRes.data?.users) ? queryRes.data.users : [];
  const rawSessions = Array.isArray(queryRes.data?.sessions) ? queryRes.data.sessions : [];
  const userById = new Map(rawUsers.filter((row) => row?.id).map((row) => [row.id, row]));
  const activeCountByUser = new Map();
  let totalActiveSessions = 0;

  for (const item of rawSessions) {
    const expiresMs = item?.expiresAt ? Date.parse(String(item.expiresAt)) : 0;
    if (Number.isFinite(expiresMs) && expiresMs > nowMs) {
      totalActiveSessions += 1;
      activeCountByUser.set(item.userId, (activeCountByUser.get(item.userId) ?? 0) + 1);
    }
  }

  const users = rawUsers.map((row) => toSafeUserDto(row, actor.id, activeCountByUser.get(row.id) ?? 0));
  const stats = {
    totalUsers: users.length,
    doctorCount: users.filter((u) => u.role === "doctor").length,
    adminCount: users.filter((u) => u.role === "admin").length,
    activeSessionCount: totalActiveSessions,
  };
  const sessionLogs = rawSessions.map((item) => toSafeSessionLog(item, userById, nowMs));
  const accessLogs = await loadMergedAdminAccessLogs({ deps, ramAuditEvents: listAdminAuditEvents(), sessionLogs });

  return { status: 200, body: { stats, users, permissionMatrix: ADMIN_PERMISSION_MATRIX, accessLogs } };
}

// Tạo tài khoản nội bộ mới do Quản trị viên thực hiện (không ghi mật khẩu vào nhật ký)
export async function createUserByAdmin({ actor, body, deps } = {}) {
  const denied = guardAdminAccess(actor, "POST /api/admin/users");
  if (denied) return denied;

  const limit = checkCreateAccountRateLimit(actor.id);
  if (!limit.ok) {
    const minutes = Math.ceil(limit.retryAfterSeconds / 60);
    return { status: 429, body: { error: `Bạn tạo tài khoản quá nhiều lần. Vui lòng thử lại sau khoảng ${minutes} phút.` } };
  }

  const validated = validateCreateUserPayload(body);
  if (!validated.ok) return { status: validated.status, body: { error: validated.error } };

  const queryRes = await callQueryDep(deps, "insertManagedUser", validated.value);
  if (!queryRes.ok) return queryRes.response;

  const created = queryRes.data;
  if (!created?.ok) {
    return { status: created?.status ?? 400, body: { error: created?.error ?? "Không thể tạo tài khoản." } };
  }
  const safeUser = toSafeUserDto(created.user, actor.id, 0);
  recordAdminAuditEvent({
    action: "Cấp tài khoản nội bộ mới",
    actorEmail: actor.email || actor.id,
    targetLabel: safeUser.email,
    detail: `Vai trò: ${safeUser.roleLabel}`,
    tone: "ok",
  });
  return { status: 201, body: { user: safeUser, message: `Đã tạo tài khoản ${safeUser.email}.` } };
}

// Cập nhật vai trò hoặc thu hồi phiên của tài khoản khác (chặn tự hạ quyền/tự khóa phiên)
export async function patchUserByAdmin({ actor, body, deps } = {}) {
  const denied = guardAdminAccess(actor, "PATCH /api/admin/users");
  if (denied) return denied;

  const validated = validatePatchUserPayload(body, actor.id);
  if (!validated.ok) return { status: validated.status, body: { error: validated.error } };

  const { targetUserId, action, role } = validated.value;
  if (action === "set_role") {
    const queryRes = await callQueryDep(deps, "updateManagedUserRole", { targetUserId, role });
    if (!queryRes.ok) return queryRes.response;
    const updated = queryRes.data;
    if (!updated?.ok) {
      return { status: updated?.status ?? 400, body: { error: updated?.error ?? "Không thể cập nhật vai trò." } };
    }
    const safeUser = toSafeUserDto(updated.user, actor.id, 0);
    const revokedCount = updated.revokedCount ?? 0;
    recordAdminAuditEvent({
      action: "Đổi vai trò tài khoản",
      actorEmail: actor.email || actor.id,
      targetLabel: safeUser.email,
      detail: `Chuyển sang ${safeUser.roleLabel}, thu hồi ${revokedCount} phiên`,
      tone: "info",
    });
    return {
      status: 200,
      body: {
        user: safeUser,
        revokedCount,
        message: `Đã chuyển ${safeUser.email} sang ${safeUser.roleLabel}. Tài khoản này cần đăng nhập lại.`,
      },
    };
  }

  const queryRes = await callQueryDep(deps, "revokeManagedUserSessions", { targetUserId });
  if (!queryRes.ok) return queryRes.response;
  const revoked = queryRes.data;
  if (!revoked?.ok) {
    return { status: revoked?.status ?? 400, body: { error: revoked?.error ?? "Không thể thu hồi phiên." } };
  }
  const revokedCount = revoked.revokedCount ?? 0;
  recordAdminAuditEvent({
    action: "Thu hồi phiên đăng nhập",
    actorEmail: actor.email || actor.id,
    targetLabel: revoked.targetEmail || targetUserId,
    detail: `Đã thu hồi ${revokedCount} phiên`,
    tone: "info",
  });
  return { status: 200, body: { targetUserId, revokedCount, message: `Đã thu hồi ${revokedCount} phiên đăng nhập.` } };
}
