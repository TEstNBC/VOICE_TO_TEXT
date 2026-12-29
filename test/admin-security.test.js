// Kiểm thử góc biên bảo mật cho khu quản trị (/admin): chống lách CSRF, giới hạn stream 16KB,
// chống lộ bí mật qua DTO/lỗi DB, chống tự hạ quyền bằng khoảng trắng và kiểm tra tĩnh truy vấn Drizzle.

import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ADMIN_MAX_BODY_BYTES } from "../lib/admin/constants.js";
import {
  readBoundedAdminJsonBody,
  validateAdminMutationHeaders,
} from "../lib/admin/request-validator.js";
import {
  clearAdminAuditEventsForTest,
  listAdminAuditEvents,
  maskIpAddress,
  recordAdminAuditEvent,
  summarizeUserAgent,
} from "../lib/admin/audit-memory.js";
import {
  createUserByAdmin,
  getAdminOverviewForUser,
  patchUserByAdmin,
} from "../lib/admin/admin-service.js";

const ADMIN = { id: "user_admin_demo", email: "admin@demo.local", role: "admin" };

// Tạo đối tượng request giả lập chứa headers để kiểm thử validateAdminMutationHeaders
function makeHeaderRequest(headers, url = "http://localhost:3000/api/admin/users") {
  return { url, headers: new Headers(headers) };
}

// Tạo đối tượng request có ReadableStream theo danh sách chunk Uint8Array và đếm số chunk đã đọc
function makeChunkedStreamRequest(chunks, onPull) {
  let index = 0;
  const body = new ReadableStream({
    pull(controller) {
      if (index >= chunks.length) {
        controller.close();
        return;
      }
      if (onPull) onPull(index);
      controller.enqueue(chunks[index]);
      index += 1;
    },
  });
  return { body, headers: new Headers({ "content-type": "application/json" }) };
}

describe("admin security edge cases", () => {
  beforeEach(() => clearAdminAuditEventsForTest());

  test("chặn bypass Origin (null, sai URL, subdomain giả, X-Forwarded-Host lệch) và Content-Length hỏng", () => {
    const base = { host: "localhost:3000", "content-type": "application/json", "sec-fetch-site": "same-origin" };
    assert.equal(validateAdminMutationHeaders(makeHeaderRequest({ ...base, origin: "null" })).status, 403);
    assert.equal(validateAdminMutationHeaders(makeHeaderRequest({ ...base, origin: "not-a-url" })).status, 403);
    assert.equal(
      validateAdminMutationHeaders(makeHeaderRequest({ ...base, origin: "http://localhost:3000.evil.com" })).status,
      403
    );

    const proxyHeaders = {
      "x-forwarded-host": "phongkham.vn, 10.0.0.2",
      host: "127.0.0.1:3000",
      "content-type": "application/json",
    };
    assert.equal(
      validateAdminMutationHeaders(makeHeaderRequest({ ...proxyHeaders, origin: "https://phongkham.vn" })).ok,
      true
    );
    assert.equal(
      validateAdminMutationHeaders(makeHeaderRequest({ ...proxyHeaders, origin: "http://127.0.0.1:3000" })).status,
      403
    );

    for (const badLen of ["-5", "abc", "12.5"]) {
      assert.equal(
        validateAdminMutationHeaders(makeHeaderRequest({ ...base, "content-length": badLen })).status,
        400
      );
    }
  });

  test("readBoundedAdminJsonBody ngắt stream ngay khi vượt 16KB, ghép đúng UTF-8 đa chunk và từ chối mảng/null", async () => {
    let pulledCount = 0;
    const chunk6k = new Uint8Array(6 * 1024).fill(65);
    const overReq = makeChunkedStreamRequest([chunk6k, chunk6k, chunk6k, chunk6k], () => {
      pulledCount += 1;
    });
    const overRes = await readBoundedAdminJsonBody(overReq, ADMIN_MAX_BODY_BYTES);
    assert.equal(overRes.status, 413);
    assert.equal(pulledCount, 3);

    const utf8Bytes = new TextEncoder().encode(JSON.stringify({ name: "BS. Nguyễn Đặng Thảo" }));
    const splitAt = 11;
    const okReq = makeChunkedStreamRequest([utf8Bytes.slice(0, splitAt), utf8Bytes.slice(splitAt)]);
    const okRes = await readBoundedAdminJsonBody(okReq);
    assert.equal(okRes.ok, true);
    assert.equal(okRes.body.name, "BS. Nguyễn Đặng Thảo");

    for (const nonObject of ["null", "[1,2]", '"chuoi"', "{sai_json"]) {
      const badReq = { text: async () => nonObject };
      assert.equal((await readBoundedAdminJsonBody(badReq)).status, 400);
    }
  });

  test("chặn lách tự hạ quyền bằng khoảng trắng, không trim/không phản chiếu mật khẩu và lọc DTO mọi chiều", async () => {
    let dbCalls = 0;
    const paddedSelf = await patchUserByAdmin({
      actor: ADMIN,
      body: { targetUserId: `  ${ADMIN.id}  `, action: "set_role", role: "doctor" },
      deps: { updateManagedUserRole: async () => { dbCalls += 1; return { ok: true, user: {} }; } },
    });
    assert.equal(paddedSelf.status, 400);
    assert.equal(dbCalls, 0);

    const badPass = "Ngắn1!";
    const shortRes = await createUserByAdmin({
      actor: ADMIN,
      body: { name: "BS. Mới", email: "moi@demo.local", password: badPass, role: "doctor" },
    });
    assert.equal(shortRes.status, 400);
    assert.equal(JSON.stringify(shortRes).includes(badPass), false);

    let receivedPassword = "";
    const paddedPassword = "  MatKhauCoKhoangTrang123  ";
    const created = await createUserByAdmin({
      actor: ADMIN,
      body: { name: "BS. Mới", email: "  MOI@DEMO.LOCAL ", password: paddedPassword, role: "doctor" },
      deps: {
        insertManagedUser: async (input) => {
          receivedPassword = input.password;
          return {
            ok: true,
            user: {
              id: "user_moi",
              name: input.name,
              email: input.email,
              role: input.role,
              password: "HASH_RO_RI",
              token: "TOKEN_RO_RI",
              refreshToken: "REFRESH_RO_RI",
            },
          };
        },
      },
    });
    assert.equal(created.status, 201);
    assert.equal(receivedPassword, paddedPassword);
    assert.equal(JSON.stringify(created.body).includes("RO_RI"), false);
  });

  test("che lỗi kết nối PostgreSQL 503, giới hạn bộ đệm vòng 50 bản ghi và che IP/User-Agent", async () => {
    const dbCrash = await getAdminOverviewForUser({
      actor: ADMIN,
      deps: {
        queryAdminUsersAndSessions: async () => {
          throw new Error("ECONNREFUSED postgres://admin:MatKhauDBBiMat@10.0.0.9:5432/phongkham");
        },
      },
    });
    assert.equal(dbCrash.status, 503);
    assert.equal(JSON.stringify(dbCrash).includes("MatKhauDBBiMat"), false);

    for (let i = 0; i < 55; i += 1) {
      recordAdminAuditEvent({ action: `Sự kiện\u0000\n#${i}`, actorEmail: ADMIN.email });
    }
    const events = listAdminAuditEvents();
    assert.equal(events.length, 50);
    assert.equal(events[0].action.includes("\n"), false);
    assert.equal(maskIpAddress("::ffff:10.20.30.40"), "10.20.30.*");
    assert.equal(maskIpAddress("2001:db8::1"), "Nội bộ");
    assert.equal(summarizeUserAgent("Mozilla/5.0 Chrome/131.0.0.0 Edg/131.0.0.0"), "Edge");
  });

  test("kiểm tra tĩnh: admin-queries không select/returning bí mật, page & route chặn quyền trước khi đọc dữ liệu", () => {
    const queriesCode = readFileSync(new URL("../lib/admin/admin-queries.js", import.meta.url), "utf8")
      .replace(/\/\/.*$/gm, "");
    const projections = [...queriesCode.matchAll(/\.(?:select|returning)\s*\(\s*\{([\s\S]*?)\}\s*\)/g)];
    assert.equal(projections.length >= 5, true);
    for (const [, block] of projections) {
      assert.equal(/\b(password|token|accessToken|refreshToken|idToken)\b/.test(block), false);
    }

    const adminPageCode = readFileSync(new URL("../app/admin/page.js", import.meta.url), "utf8");
    assert.ok(adminPageCode.indexOf("if (!canAccessAdmin(user))") < adminPageCode.indexOf("getAdminOverviewForUser("));

    const usersRouteCode = readFileSync(new URL("../app/api/admin/users/route.js", import.meta.url), "utf8");
    const overviewRouteCode = readFileSync(new URL("../app/api/admin/overview/route.js", import.meta.url), "utf8");
    assert.ok(usersRouteCode.indexOf("checkAdminAuth(user)") < usersRouteCode.indexOf("readBoundedAdminJsonBody(request)"));
    assert.equal(usersRouteCode.includes('"Cache-Control": "no-store"'), true);
    assert.equal(overviewRouteCode.includes('"Cache-Control": "no-store"'), true);
  });
});
