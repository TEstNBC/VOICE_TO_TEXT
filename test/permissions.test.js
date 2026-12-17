import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { canAccessAdmin, canViewCase } from "../lib/permissions.js";

describe("canViewCase", () => {
  const caseOfDoctor1 = { id: "CA-001", doctorId: "user_bacsi1_demo" };
  const caseOfDoctor2 = { id: "CA-004", doctorId: "user_bacsi2_demo" };

  test("bác sĩ được xem ca khám của chính mình", () => {
    const doctor1 = { id: "user_bacsi1_demo", role: "doctor" };
    assert.equal(canViewCase(doctor1, caseOfDoctor1), true);
  });

  test("bác sĩ không được xem ca khám của bác sĩ khác", () => {
    const doctor1 = { id: "user_bacsi1_demo", role: "doctor" };
    assert.equal(canViewCase(doctor1, caseOfDoctor2), false);
  });

  test("admin không được xem ca khám của bác sĩ", () => {
    const admin = { id: "user_admin_demo", role: "admin" };
    assert.equal(canViewCase(admin, caseOfDoctor1), false);
  });

  test("admin không được xem ca khám kể cả khi doctorId trùng id của admin", () => {
    const admin = { id: "user_admin_demo", role: "admin" };
    const matchingCase = { id: "CA-999", doctorId: "user_admin_demo" };
    assert.equal(canViewCase(admin, matchingCase), false);
  });

  test("trả về false khi user là null hoặc undefined", () => {
    assert.equal(canViewCase(null, caseOfDoctor1), false);
    assert.equal(canViewCase(undefined, caseOfDoctor1), false);
  });

  test("trả về false khi user không phải object", () => {
    assert.equal(canViewCase("user_bacsi1_demo", caseOfDoctor1), false);
    assert.equal(canViewCase(123, caseOfDoctor1), false);
  });

  test("trả về false khi user thiếu id hoặc id rỗng", () => {
    assert.equal(canViewCase({ role: "doctor" }, caseOfDoctor1), false);
    assert.equal(canViewCase({ id: "", role: "doctor" }, caseOfDoctor1), false);
    assert.equal(
      canViewCase({ id: "   ", role: "doctor" }, caseOfDoctor1),
      false
    );
  });

  test("trả về false khi caseRecord là null hoặc undefined", () => {
    const doctor1 = { id: "user_bacsi1_demo", role: "doctor" };
    assert.equal(canViewCase(doctor1, null), false);
    assert.equal(canViewCase(doctor1, undefined), false);
  });

  test("trả về false khi caseRecord thiếu doctorId hoặc doctorId rỗng", () => {
    const doctor1 = { id: "user_bacsi1_demo", role: "doctor" };
    assert.equal(canViewCase(doctor1, { id: "CA-001" }), false);
    assert.equal(canViewCase(doctor1, { id: "CA-001", doctorId: "" }), false);
    assert.equal(
      canViewCase(doctor1, { id: "CA-001", doctorId: "   " }),
      false
    );
  });

  test("trả về false với mọi vai trò lạ hoặc thiếu vai trò", () => {
    assert.equal(
      canViewCase({ id: "user_bacsi1_demo", role: "nurse" }, caseOfDoctor1),
      false
    );
    assert.equal(
      canViewCase({ id: "user_bacsi1_demo" }, caseOfDoctor1),
      false
    );
  });
});

describe("canAccessAdmin - kiểm tra quyền truy cập khu quản trị (/admin)", () => {
  test("trả về true với tài khoản admin có id hợp lệ", () => {
    assert.equal(
      canAccessAdmin({ id: "user_admin_demo", role: "admin" }),
      true
    );
  });

  test("trả về false với tài khoản bác sĩ", () => {
    assert.equal(
      canAccessAdmin({ id: "user_bacsi1_demo", role: "doctor" }),
      false
    );
  });

  test("trả về false với vai trò lạ, sai hoa thường, dư khoảng trắng hoặc thiếu vai trò", () => {
    assert.equal(canAccessAdmin({ id: "user_1", role: "nurse" }), false);
    assert.equal(canAccessAdmin({ id: "user_2", role: "superadmin" }), false);
    assert.equal(canAccessAdmin({ id: "user_3", role: "Admin" }), false);
    assert.equal(canAccessAdmin({ id: "user_4", role: "ADMIN" }), false);
    assert.equal(canAccessAdmin({ id: "user_5", role: " admin " }), false);
    assert.equal(canAccessAdmin({ id: "user_6", role: ["admin"] }), false);
    assert.equal(canAccessAdmin({ id: "user_7" }), false);
  });

  test("trả về false khi thiếu id hoặc id chỉ có khoảng trắng", () => {
    assert.equal(canAccessAdmin({ role: "admin" }), false);
    assert.equal(canAccessAdmin({ id: "", role: "admin" }), false);
    assert.equal(canAccessAdmin({ id: "   ", role: "admin" }), false);
    assert.equal(canAccessAdmin({ id: 123, role: "admin" }), false);
  });

  test("trả về false khi user là null, undefined, chuỗi, số hoặc mảng", () => {
    assert.equal(canAccessAdmin(null), false);
    assert.equal(canAccessAdmin(undefined), false);
    assert.equal(canAccessAdmin("user_admin_demo"), false);
    assert.equal(canAccessAdmin(42), false);
    assert.equal(canAccessAdmin([]), false);
  });
});
