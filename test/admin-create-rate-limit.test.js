// Kiểm thử giới hạn số lần tạo tài khoản của Quản trị viên (cửa sổ trượt trong RAM).
// Chạy độc lập bằng node --test với deps giả lập, không cần PostgreSQL.

import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  CREATE_ACCOUNT_MAX_ATTEMPTS,
  CREATE_ACCOUNT_WINDOW_MS,
  checkCreateAccountRateLimit,
  clearCreateAccountAttemptsForTest,
} from "../lib/admin/create-rate-limit.js";
import { clearAdminAuditEventsForTest, listAdminAuditEvents } from "../lib/admin/audit-memory.js";
import { createUserByAdmin } from "../lib/admin/admin-service.js";

const ADMIN = { id: "user_admin_demo", email: "admin@demo.local", role: "admin" };
const OTHER_ADMIN = { id: "user_admin_2", email: "admin2@demo.local", role: "admin" };
const DOCTOR = { id: "user_bacsi1_demo", email: "bacsi1@demo.local", role: "doctor" };
const GOOD_BODY = { name: "BS. Demo 3", email: "bacsi3@demo.local", password: "MatKhauDemo2026!", role: "doctor" };

describe("giới hạn số lần tạo tài khoản", () => {
  beforeEach(() => {
    clearCreateAccountAttemptsForTest();
    clearAdminAuditEventsForTest();
  });

  test("cho phép đủ số lần tối đa rồi chặn lần kế tiếp kèm số giây phải chờ", () => {
    const start = 1_000_000;
    for (let i = 0; i < CREATE_ACCOUNT_MAX_ATTEMPTS; i += 1) {
      assert.equal(checkCreateAccountRateLimit(ADMIN.id, start + i).ok, true);
    }
    const blocked = checkCreateAccountRateLimit(ADMIN.id, start + 1000);
    assert.equal(blocked.ok, false);
    assert.ok(blocked.retryAfterSeconds >= 1);
    assert.ok(blocked.retryAfterSeconds <= CREATE_ACCOUNT_WINDOW_MS / 1000);
  });

  test("hết cửa sổ thời gian thì được thử lại", () => {
    const start = 2_000_000;
    for (let i = 0; i < CREATE_ACCOUNT_MAX_ATTEMPTS; i += 1) checkCreateAccountRateLimit(ADMIN.id, start);
    assert.equal(checkCreateAccountRateLimit(ADMIN.id, start + 1).ok, false);
    assert.equal(checkCreateAccountRateLimit(ADMIN.id, start + CREATE_ACCOUNT_WINDOW_MS + 1).ok, true);
  });

  test("mỗi Quản trị viên có bộ đếm riêng", () => {
    const start = 3_000_000;
    for (let i = 0; i < CREATE_ACCOUNT_MAX_ATTEMPTS; i += 1) checkCreateAccountRateLimit(ADMIN.id, start);
    assert.equal(checkCreateAccountRateLimit(ADMIN.id, start).ok, false);
    assert.equal(checkCreateAccountRateLimit(OTHER_ADMIN.id, start).ok, true);
  });

  test("service trả 429 khi vượt giới hạn và không chạm vào database", async () => {
    let dbCalls = 0;
    const deps = {
      insertManagedUser: async () => {
        dbCalls += 1;
        return { ok: true, user: { id: "u", name: "x", email: "x@demo.local", role: "doctor", emailVerified: true } };
      },
    };
    for (let i = 0; i < CREATE_ACCOUNT_MAX_ATTEMPTS; i += 1) {
      const res = await createUserByAdmin({ actor: ADMIN, body: GOOD_BODY, deps });
      assert.equal(res.status, 201);
    }
    const blocked = await createUserByAdmin({ actor: ADMIN, body: GOOD_BODY, deps });
    assert.equal(blocked.status, 429);
    assert.match(blocked.body.error, /quá nhiều lần/);
    assert.equal(dbCalls, CREATE_ACCOUNT_MAX_ATTEMPTS);
    assert.equal(JSON.stringify(blocked).includes(GOOD_BODY.password), false);
  });

  test("đúng mốc hết cửa sổ 10 phút thì lần thử cũ nhất đã hết hạn", () => {
    const start = 5_000_000;
    for (let i = 0; i < CREATE_ACCOUNT_MAX_ATTEMPTS; i += 1) checkCreateAccountRateLimit(ADMIN.id, start);
    assert.equal(checkCreateAccountRateLimit(ADMIN.id, start + CREATE_ACCOUNT_WINDOW_MS - 1).ok, false);
    assert.equal(checkCreateAccountRateLimit(ADMIN.id, start + CREATE_ACCOUNT_WINDOW_MS).ok, true);
  });

  test("chưa đăng nhập nhận 401 và lần bị chặn 429 không ghi thêm nhật ký", async () => {
    const anonymous = await createUserByAdmin({ actor: null, body: GOOD_BODY, deps: {} });
    assert.equal(anonymous.status, 401);

    const deps = { insertManagedUser: async () => ({ ok: true, user: { id: "u", name: "x", email: "x@demo.local", role: "doctor", emailVerified: true } }) };
    for (let i = 0; i < CREATE_ACCOUNT_MAX_ATTEMPTS; i += 1) await createUserByAdmin({ actor: ADMIN, body: GOOD_BODY, deps });
    const eventsBefore = listAdminAuditEvents().length;
    const blocked = await createUserByAdmin({ actor: ADMIN, body: GOOD_BODY, deps });
    assert.equal(blocked.status, 429);
    assert.equal(listAdminAuditEvents().length, eventsBefore);
  });

  test("bác sĩ bị chặn 403 và không làm tăng bộ đếm của ai", async () => {
    const res = await createUserByAdmin({ actor: DOCTOR, body: GOOD_BODY, deps: {} });
    assert.equal(res.status, 403);
    for (let i = 0; i < CREATE_ACCOUNT_MAX_ATTEMPTS; i += 1) {
      assert.equal(checkCreateAccountRateLimit(DOCTOR.id, 4_000_000).ok, true);
    }
  });
});
