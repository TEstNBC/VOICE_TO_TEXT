// Kiểm thử tự động cho tầng nghiệp vụ & bảo mật khu quản trị (/admin).
// Chạy độc lập bằng node --test với deps giả lập, không cần kết nối PostgreSQL thật.

import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { canAccessAdmin, canViewCase } from "../lib/permissions.js";
import { ADMIN_MAX_BODY_BYTES, ADMIN_PERMISSION_MATRIX } from "../lib/admin/constants.js";
import { validateAdminMutationHeaders } from "../lib/admin/request-validator.js";
import { clearAdminAuditEventsForTest, listAdminAuditEvents } from "../lib/admin/audit-memory.js";
import { createUserByAdmin, getAdminOverviewForUser, patchUserByAdmin } from "../lib/admin/admin-service.js";

const ADMIN = { id: "user_admin_demo", email: "admin@demo.local", role: "admin" };
const DOCTOR = { id: "user_bacsi1_demo", email: "bacsi1@demo.local", role: "doctor" };

// Tạo request giả lập có Headers để kiểm tra bộ lọc CSRF / Content-Type / Content-Length
function makeMockRequest(headerMap, url = "http://localhost:3000/api/admin/users") {
  return { url, headers: new Headers(headerMap) };
}

describe("admin-service & request-validator", () => {
  beforeEach(() => clearAdminAuditEventsForTest());

  test("chặn 401 chưa đăng nhập và 403 bác sĩ trước khi gọi DB cho cả 3 nghiệp vụ", async () => {
    let queryCalls = 0;
    const spyDeps = {
      queryAdminUsersAndSessions: async () => { queryCalls += 1; return { users: [], sessions: [] }; },
      insertManagedUser: async () => { queryCalls += 1; return { ok: true, user: {} }; },
      updateManagedUserRole: async () => { queryCalls += 1; return { ok: true, user: {} }; },
      revokeManagedUserSessions: async () => { queryCalls += 1; return { ok: true, revokedCount: 0 }; },
    };

    assert.equal((await getAdminOverviewForUser({ actor: null, deps: spyDeps })).status, 401);
    assert.equal((await createUserByAdmin({ actor: null, body: {}, deps: spyDeps })).status, 401);
    assert.equal((await patchUserByAdmin({ actor: null, body: {}, deps: spyDeps })).status, 401);
    assert.equal((await getAdminOverviewForUser({ actor: DOCTOR, deps: spyDeps })).status, 403);
    assert.equal((await createUserByAdmin({ actor: DOCTOR, body: {}, deps: spyDeps })).status, 403);
    assert.equal((await patchUserByAdmin({ actor: DOCTOR, body: {}, deps: spyDeps })).status, 403);
    assert.equal(queryCalls, 0);
  });

  test("validateAdminMutationHeaders chặn CSRF, sai Content-Type, quá 16KB và cho qua same-origin", () => {
    const check = (headers) => validateAdminMutationHeaders(makeMockRequest(headers));
    assert.equal(check({ "sec-fetch-site": "cross-site", "content-type": "application/json" }).status, 403);
    assert.equal(check({ origin: "https://evil.example", host: "localhost:3000", "content-type": "application/json" }).status, 403);
    assert.equal(check({ origin: "http://localhost:3000", host: "localhost:3000", "content-type": "text/plain" }).status, 415);
    assert.equal(check({
      origin: "http://localhost:3000",
      host: "localhost:3000",
      "content-type": "application/json",
      "content-length": String(ADMIN_MAX_BODY_BYTES + 1),
    }).status, 413);
    assert.equal(check({
      "sec-fetch-site": "same-origin",
      origin: "http://localhost:3000",
      host: "localhost:3000",
      "content-type": "application/json; charset=utf-8",
      "content-length": "256",
    }).ok, true);
  });

  test("lọc trắng DTO không làm lộ password, accessToken hay session.token ra JSON", async () => {
    const futureDate = new Date(Date.now() + 3600_000).toISOString();
    const res = await getAdminOverviewForUser({
      actor: ADMIN,
      deps: {
        queryAdminUsersAndSessions: async () => ({
          users: [{
            id: ADMIN.id,
            name: "Quản trị Demo",
            email: ADMIN.email,
            role: "admin",
            emailVerified: true,
            createdAt: new Date().toISOString(),
            password: "HASH_BI_MAT",
            accessToken: "ACCESS_BI_MAT",
            refreshToken: "REFRESH_BI_MAT",
            idToken: "ID_BI_MAT",
          }],
          sessions: [{
            id: "sess_1",
            userId: ADMIN.id,
            token: "TOKEN_BI_MAT",
            expiresAt: futureDate,
            createdAt: new Date().toISOString(),
            ipAddress: "192.168.1.25",
            userAgent: "Mozilla/5.0 Chrome/131.0.0.0",
          }],
        }),
      },
    });

    assert.equal(res.status, 200);
    const serialized = JSON.stringify(res.body);
    for (const secret of ["HASH_BI_MAT", "TOKEN_BI_MAT", "ACCESS_BI_MAT", "REFRESH_BI_MAT", "ID_BI_MAT"]) {
      assert.equal(serialized.includes(secret), false);
    }
    for (const key of ['"password"', '"accessToken"', '"refreshToken"', '"idToken"', '"token"']) {
      assert.equal(serialized.includes(key), false);
    }
    assert.equal(res.body.accessLogs[0].detail.includes("192.168.1.*"), true);
    assert.equal(res.body.accessLogs[0].detail.includes("192.168.1.25"), false);
  });

  test("chặn admin tự hạ vai trò hoặc tự thu hồi phiên của chính mình (400, không gọi DB)", async () => {
    let dbCalls = 0;
    const deps = {
      updateManagedUserRole: async () => { dbCalls += 1; return { ok: true, user: {} }; },
      revokeManagedUserSessions: async () => { dbCalls += 1; return { ok: true, revokedCount: 1 }; },
    };

    const selfDemote = await patchUserByAdmin({
      actor: ADMIN,
      body: { targetUserId: ADMIN.id, action: "set_role", role: "doctor" },
      deps,
    });
    const selfRevoke = await patchUserByAdmin({
      actor: ADMIN,
      body: { targetUserId: ADMIN.id, action: "revoke_sessions" },
      deps,
    });
    assert.equal(selfDemote.status, 400);
    assert.equal(selfRevoke.status, 400);
    assert.equal(dbCalls, 0);
  });

  test("tạo tài khoản (201), trùng email (409), đổi vai trò (200), thu hồi phiên (200) và không log mật khẩu", async () => {
    const plainPassword = "MatKhauKhoiTao#2026!";
    const created = await createUserByAdmin({
      actor: ADMIN,
      body: { name: "BS. Demo 3", email: "bacsi3@demo.local", password: plainPassword, role: "doctor" },
      deps: {
        insertManagedUser: async (input) => ({
          ok: true,
          user: { id: "user_new_3", name: input.name, email: input.email, role: input.role, emailVerified: true },
        }),
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.user.email, "bacsi3@demo.local");

    const duplicate = await createUserByAdmin({
      actor: ADMIN,
      body: { name: "BS. Demo 3", email: "bacsi3@demo.local", password: plainPassword, role: "doctor" },
      deps: { insertManagedUser: async () => ({ ok: false, status: 409, error: "Email này đã tồn tại trong hệ thống." }) },
    });
    assert.equal(duplicate.status, 409);

    const roleUpdated = await patchUserByAdmin({
      actor: ADMIN,
      body: { targetUserId: DOCTOR.id, action: "set_role", role: "admin" },
      deps: {
        updateManagedUserRole: async () => ({
          ok: true,
          user: { id: DOCTOR.id, name: "Bác sĩ Demo 1", email: DOCTOR.email, role: "admin", emailVerified: true },
          revokedCount: 3,
        }),
      },
    });
    assert.equal(roleUpdated.status, 200);
    assert.equal(roleUpdated.body.user.role, "admin");
    // Đổi role phải báo số phiên đã thu hồi và ghi vào nhật ký
    assert.equal(roleUpdated.body.revokedCount, 3);
    assert.equal(JSON.stringify(listAdminAuditEvents()).includes("thu hồi 3 phiên"), true);

    const revoked = await patchUserByAdmin({
      actor: ADMIN,
      body: { targetUserId: DOCTOR.id, action: "revoke_sessions" },
      deps: { revokeManagedUserSessions: async () => ({ ok: true, targetEmail: DOCTOR.email, revokedCount: 2 }) },
    });
    assert.equal(revoked.status, 200);
    assert.equal(revoked.body.revokedCount, 2);
    assert.equal(JSON.stringify(listAdminAuditEvents()).includes(plainPassword), false);
  });

  test("ADMIN_PERMISSION_MATRIX khớp 100% với hàm canViewCase và canAccessAdmin", () => {
    const ownCase = { id: "CA-001", doctorId: DOCTOR.id };
    const otherCase = { id: "CA-004", doctorId: "user_bacsi2_demo" };
    const byId = new Map(ADMIN_PERMISSION_MATRIX.map((row) => [row.id, row]));

    assert.equal(byId.get("assigned_cases").doctor.view, canViewCase(DOCTOR, ownCase));
    assert.equal(byId.get("assigned_cases").admin.view, canViewCase(ADMIN, ownCase));
    assert.equal(byId.get("other_cases").doctor.view, canViewCase(DOCTOR, otherCase));
    assert.equal(byId.get("other_cases").admin.view, canViewCase(ADMIN, otherCase));
    assert.equal(byId.get("admin_accounts").doctor.view, canAccessAdmin(DOCTOR));
    assert.equal(byId.get("admin_accounts").admin.view, canAccessAdmin(ADMIN));
  });
});
