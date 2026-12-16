import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { getCaseForUser, listCasesForUser } from "../lib/cases.js";
import { SAMPLE_CASES } from "../lib/sample-cases.js";

describe("cases service (getCaseForUser & listCasesForUser)", () => {
  const doctor1 = { id: "user_bacsi1_demo", role: "doctor" };
  const doctor2 = { id: "user_bacsi2_demo", role: "doctor" };
  const admin = { id: "user_admin_demo", role: "admin" };

  test("getCaseForUser trả 401 khi chưa đăng nhập", () => {
    const res = getCaseForUser(null, "CA-001");
    assert.equal(res.status, 401);
    assert.ok(res.body.error);
  });

  test("getCaseForUser trả 200 và đúng ca khám khi bác sĩ xem ca của mình", () => {
    const res = getCaseForUser(doctor1, "CA-001");
    assert.equal(res.status, 200);
    assert.equal(res.body.case.id, "CA-001");
    assert.equal(res.body.case.doctorId, doctor1.id);
  });

  test("getCaseForUser trả 403 khi bác sĩ xem ca của bác sĩ khác", () => {
    const res = getCaseForUser(doctor1, "CA-004");
    assert.equal(res.status, 403);
    assert.equal(res.body.case, undefined);
  });

  test("getCaseForUser trả 404 khi mã ca không tồn tại", () => {
    const res = getCaseForUser(doctor1, "CA-999");
    assert.equal(res.status, 404);
    assert.ok(res.body.error);
  });

  test("getCaseForUser trả 403 khi admin cố mở ca khám", () => {
    const res = getCaseForUser(admin, "CA-001");
    assert.equal(res.status, 403);
    assert.equal(res.body.case, undefined);
  });

  test("listCasesForUser trả 401 khi chưa đăng nhập", () => {
    const res = listCasesForUser(null);
    assert.equal(res.status, 401);
    assert.ok(res.body.error);
  });

  test("listCasesForUser chỉ trả các ca thuộc đúng bác sĩ và trả rỗng cho admin", () => {
    const resDoctor1 = listCasesForUser(doctor1);
    assert.equal(resDoctor1.status, 200);
    assert.ok(resDoctor1.body.cases.length > 0);
    assert.ok(
      resDoctor1.body.cases.every((item) => item.doctorId === doctor1.id)
    );

    const resDoctor2 = listCasesForUser(doctor2);
    assert.equal(resDoctor2.status, 200);
    assert.ok(resDoctor2.body.cases.length > 0);
    assert.ok(
      resDoctor2.body.cases.every((item) => item.doctorId === doctor2.id)
    );
    assert.equal(
      resDoctor1.body.cases.length + resDoctor2.body.cases.length,
      SAMPLE_CASES.length
    );

    const resAdmin = listCasesForUser(admin);
    assert.equal(resAdmin.status, 200);
    assert.deepEqual(resAdmin.body.cases, []);
  });
});
