// Kiểm thử hàm thuần của khu quản trị: chuẩn hóa thời gian, lọc trắng DTO, nhật ký phiên, làm sạch chuỗi nhật ký.
// Chỉ dùng dữ liệu giả. maskIpAddress/summarizeUserAgent đã có test ở admin-security.test.js nên không lặp.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { toIsoTimestamp, toSafeSessionLog, toSafeUserDto } from "../lib/admin/admin-service-helpers.js";
import {
  buildAuditDedupeKey,
  normalizeTimestamp,
  resolveAuditTimeMs,
  sanitizeAuditText,
} from "../lib/admin/audit-memory-helpers.js";

const NOW_MS = Date.parse("2026-12-25T10:00:00.000Z");

describe("toIsoTimestamp", () => {
  test("Date và chuỗi ngày hợp lệ ra chuỗi ISO", () => {
    assert.equal(toIsoTimestamp(new Date("2026-12-25T01:02:03Z")), "2026-12-25T01:02:03.000Z");
    assert.equal(toIsoTimestamp("2026-12-25T01:02:03Z"), "2026-12-25T01:02:03.000Z");
  });

  test("Date sai, chuỗi sai, null, số đều ra null", () => {
    assert.equal(toIsoTimestamp(new Date("khong-phai-ngay")), null);
    assert.equal(toIsoTimestamp("khong-phai-ngay"), null);
    assert.equal(toIsoTimestamp(null), null);
    assert.equal(toIsoTimestamp(1766649600000), null);
  });
});

describe("toSafeUserDto", () => {
  const row = {
    id: "u1",
    name: "Bác sĩ Giả",
    email: "bsgia@demo.local",
    role: "admin",
    emailVerified: 1,
    createdAt: "2026-12-01T00:00:00Z",
    password: "mat-khau-gia",
    token: "token-gia",
    accountId: "acc-gia",
  };

  test("chỉ trả đúng bộ 9 khóa, không lọt password/token/accountId", () => {
    const dto = toSafeUserDto(row, "u1", 2);
    assert.deepEqual(Object.keys(dto).sort(), [
      "activeSessionCount", "createdAt", "email", "emailVerified", "id",
      "isCurrentUser", "name", "role", "roleLabel",
    ]);
    assert.equal(dto.roleLabel, "Quản trị viên");
    assert.equal(dto.emailVerified, true);
    assert.equal(dto.createdAt, "2026-12-01T00:00:00.000Z");
    assert.equal(dto.activeSessionCount, 2);
  });

  test("vai trò lạ hoặc thiếu thì về doctor", () => {
    assert.equal(toSafeUserDto({ ...row, role: "superuser" }, "x").role, "doctor");
    assert.equal(toSafeUserDto({ id: "u2" }, "x").role, "doctor");
    assert.equal(toSafeUserDto({ id: "u2" }, "x").roleLabel, "Bác sĩ");
  });

  test("isCurrentUser đúng/sai theo actorId", () => {
    assert.equal(toSafeUserDto(row, "u1").isCurrentUser, true);
    assert.equal(toSafeUserDto(row, "u9").isCurrentUser, false);
    assert.equal(toSafeUserDto(row, undefined).isCurrentUser, false);
  });

  test("activeSessionCount không hữu hạn thì về 0", () => {
    assert.equal(toSafeUserDto(row, "u1", Number.NaN).activeSessionCount, 0);
    assert.equal(toSafeUserDto(row, "u1", Infinity).activeSessionCount, 0);
  });

  test("đầu vào undefined không ném lỗi", () => {
    const dto = toSafeUserDto(undefined, undefined);
    assert.equal(dto.id, "");
    assert.equal(dto.createdAt, null);
    assert.equal(dto.isCurrentUser, false);
  });
});

describe("toSafeSessionLog", () => {
  const users = new Map([["u1", { email: "bsgia@demo.local", role: "doctor" }]]);
  const session = {
    id: "s1",
    userId: "u1",
    token: "token-bi-mat-gia",
    ipAddress: "203.0.113.9",
    userAgent: "Mozilla/5.0 Chrome/120.0",
    expiresAt: "2026-12-26T00:00:00Z",
    createdAt: "2026-12-25T08:00:00Z",
  };

  test("che IP, không lộ token, id có tiền tố sess_", () => {
    const log = toSafeSessionLog(session, users, NOW_MS);
    const json = JSON.stringify(log);
    assert.equal(log.id, "sess_s1");
    assert.equal(log.detail, "IP 203.0.113.*");
    assert.equal(log.targetLabel, "Chrome");
    assert.equal(json.includes("token-bi-mat-gia"), false);
    assert.equal(json.includes("203.0.113.9"), false);
    assert.equal(Object.hasOwn(log, "token"), false);
  });

  test("phiên còn hạn là ok, hết hạn là info", () => {
    assert.equal(toSafeSessionLog(session, users, NOW_MS).tone, "ok");
    const expired = toSafeSessionLog({ ...session, expiresAt: "2026-12-24T00:00:00Z" }, users, NOW_MS);
    assert.equal(expired.tone, "info");
    assert.equal(expired.action, "Phiên đăng nhập đã hết hạn");
  });

  test("thiếu chủ tài khoản thì ghi Tài khoản nội bộ", () => {
    const log = toSafeSessionLog({ ...session, userId: "khong-co" }, users, NOW_MS);
    assert.equal(log.actorEmail, "Tài khoản nội bộ");
    assert.equal(log.actorRole, "doctor");
  });

  test("thiếu createdAt thì dùng nowMs", () => {
    const log = toSafeSessionLog({ ...session, createdAt: undefined }, users, NOW_MS);
    assert.equal(log.createdAt, new Date(NOW_MS).toISOString());
  });
});

describe("sanitizeAuditText", () => {
  test("bỏ ký tự điều khiển và cắt khoảng trắng", () => {
    assert.equal(sanitizeAuditText("  dòng 1\ndòng\u00002  "), "dòng 1dòng2");
  });

  test("cắt đúng maxLength, mặc định 160", () => {
    assert.equal(sanitizeAuditText("a".repeat(300)).length, 160);
    assert.equal(sanitizeAuditText("abcdef", 3), "abc");
  });

  test("không phải chuỗi thì ra chuỗi rỗng", () => {
    for (const value of [null, undefined, 42, {}, ["a"]]) {
      assert.equal(sanitizeAuditText(value), "");
    }
  });
});

describe("normalizeTimestamp và resolveAuditTimeMs", () => {
  test("Date/chuỗi hợp lệ ra ISO, sai thì dùng fallbackMs", () => {
    assert.equal(normalizeTimestamp(new Date("2026-12-25T01:00:00Z")), "2026-12-25T01:00:00.000Z");
    assert.equal(normalizeTimestamp("2026-12-25T01:00:00Z"), "2026-12-25T01:00:00.000Z");
    assert.equal(normalizeTimestamp("sai", NOW_MS), new Date(NOW_MS).toISOString());
    assert.equal(normalizeTimestamp(null, NOW_MS), new Date(NOW_MS).toISOString());
  });

  test("now hữu hạn thắng, rồi Date, rồi chuỗi", () => {
    const date = new Date("2026-12-25T01:00:00Z");
    assert.equal(resolveAuditTimeMs(date, 123), 123);
    assert.equal(resolveAuditTimeMs(date, Number.NaN), date.getTime());
    assert.equal(resolveAuditTimeMs("2026-12-25T01:00:00Z", undefined), date.getTime());
  });

  test("không có gì hợp lệ thì gần Date.now()", () => {
    const before = Date.now();
    const result = resolveAuditTimeMs("sai", undefined);
    assert.ok(result >= before && result <= Date.now());
  });
});

describe("buildAuditDedupeKey", () => {
  const base = { action: "a", actorEmail: "e", targetLabel: "t", detail: "d" };

  test("cùng 4 trường thì cùng khóa, đổi 1 trường thì khác", () => {
    assert.equal(buildAuditDedupeKey(base), buildAuditDedupeKey({ ...base }));
    for (const field of Object.keys(base)) {
      assert.notEqual(buildAuditDedupeKey({ ...base, [field]: "khac" }), buildAuditDedupeKey(base));
    }
  });

  test("không nhập nhằng khi giá trị chứa dấu |", () => {
    const one = buildAuditDedupeKey({ ...base, action: "a", actorEmail: "b|c" });
    const two = buildAuditDedupeKey({ ...base, action: "a|b", actorEmail: "c" });
    assert.notEqual(one, two);
  });
});
