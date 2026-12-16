import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { canViewCase } from "../lib/permissions.js";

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
