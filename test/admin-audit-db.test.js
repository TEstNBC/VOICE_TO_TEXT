// Kiểm thử tự động cho việc T14: gộp/khử trùng/cắt 40 nhật ký, móc người ghi bền bắn-và-quên và fallback RAM.
// Chạy hoàn toàn bằng deps giả lập trong bộ nhớ, tuyệt đối không ghi hay đọc PostgreSQL thật khi chạy node --test.

import { afterEach, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  clearAdminAuditEventsForTest,
  listAdminAuditEvents,
  recordAdminAuditEvent,
  setAdminAuditPersister,
} from "../lib/admin/audit-memory.js";
import { loadMergedAdminAccessLogs, mergeAdminAccessLogs } from "../lib/admin/audit-merge.js";
import { getAdminOverviewForUser } from "../lib/admin/admin-service.js";

const ADMIN = { id: "user_admin_demo", email: "admin@demo.local", role: "admin" };

const T14_CHECKED_FILES = [
  "lib/db/schema.js",
  "lib/admin/audit-memory.js",
  "lib/admin/audit-persist.js",
  "lib/admin/audit-retention.js",
  "lib/admin/audit-merge.js",
  "lib/admin/admin-queries.js",
  "lib/admin/admin-service.js",
  "app/admin/page.js",
  "app/api/admin/overview/route.js",
  "app/api/admin/users/route.js",
  "test/admin-audit-db.test.js",
  "test/admin-audit-retention.test.js",
];

describe("T14 — Nhật ký khu quản trị bền vững (gộp, persister bắn-và-quên & fallback RAM)", () => {
  beforeEach(() => clearAdminAuditEventsForTest());
  afterEach(() => clearAdminAuditEventsForTest());

  test("mergeAdminAccessLogs gộp DB + RAM + phiên, khử trùng theo id, lọc trắng DTO, sắp xếp giảm dần và cắt đúng 40 dòng", () => {
    const dbEvents = [
      {
        id: "audit_100_1", category: "admin", action: "Đổi vai trò tài khoản (từ DB)",
        actorEmail: ADMIN.email, actorRole: "admin", targetLabel: "bacsi1@demo.local",
        detail: "Chuyển sang Quản trị viên", tone: "info", createdAt: "2026-12-17T07:00:00.000Z",
        password: "BI_MAT_KHONG_DUOC_LOT", token: "TOKEN_KHONG_DUOC_LOT",
      },
      {
        id: "audit_090_1", category: "security", action: "Cảnh báo 403 cũ trước khi restart",
        actorEmail: "bacsi2@demo.local", actorRole: "doctor", targetLabel: "GET /admin",
        detail: "Từ chối truy cập", tone: "alert", createdAt: "2026-12-17T06:00:00.000Z",
      },
    ];

    const ramEvents = [
      {
        id: "audit_100_1", category: "admin", action: "Bản sao trùng trong RAM",
        actorEmail: ADMIN.email, actorRole: "admin", targetLabel: "bacsi1@demo.local",
        detail: "Trùng id", tone: "info", createdAt: "2026-12-17T07:00:00.000Z",
      },
    ];
    for (let i = 1; i <= 45; i += 1) {
      const minute = String(i).padStart(2, "0");
      ramEvents.push({
        id: `audit_extra_${i}`, category: "admin", action: `Sự kiện #${i}`,
        actorEmail: ADMIN.email, actorRole: "admin", targetLabel: `muc-${i}`,
        detail: "", tone: "ok", createdAt: `2026-12-17T06:${minute}:00.000Z`,
      });
    }

    const sessionLogs = [{
      id: "sess_newest", category: "session", action: "Phiên đăng nhập đang hoạt động",
      actorEmail: ADMIN.email, actorRole: "admin", targetLabel: "Chrome",
      detail: "IP 127.0.0.*", tone: "ok", createdAt: "2026-12-17T08:30:00.000Z",
    }];

    const merged = mergeAdminAccessLogs({ dbAuditEvents: dbEvents, ramAuditEvents: ramEvents, sessionLogs });
    assert.equal(merged.length, 40);
    assert.equal(merged[0].id, "sess_newest");
    assert.equal(merged[1].id, "audit_100_1");
    assert.equal(merged[1].action, "Đổi vai trò tài khoản (từ DB)");
    assert.equal(merged.filter((x) => x.id === "audit_100_1").length, 1);

    for (let i = 1; i < merged.length; i += 1) {
      assert.ok(Date.parse(merged[i - 1].createdAt) >= Date.parse(merged[i].createdAt));
    }
    const serialized = JSON.stringify(merged);
    assert.equal(serialized.includes("BI_MAT_KHONG_DUOC_LOT") || serialized.includes("TOKEN_KHONG_DUOC_LOT"), false);
  });

  test("recordAdminAuditEvent gọi persister đúng 1 lần; persister ném lỗi đồng bộ hoặc reject vẫn trả entry bình thường", async () => {
    const persisted = [];
    setAdminAuditPersister((item) => { persisted.push(item); });

    const entry1 = recordAdminAuditEvent({
      action: "Đổi vai trò tài khoản", actorEmail: ADMIN.email,
      targetLabel: "bacsi1@demo.local", detail: "Chuyển sang Quản trị viên", tone: "info",
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(persisted.length, 1);
    assert.equal(persisted[0], entry1);

    setAdminAuditPersister(() => { throw new Error("Lỗi kết nối DB đồng bộ"); });
    const entry2 = recordAdminAuditEvent({ action: "Thử lỗi sync", actorEmail: ADMIN.email });
    assert.ok(entry2.id.startsWith("audit_"));

    setAdminAuditPersister(async () => { throw new Error("Lỗi kết nối DB bất đồng bộ"); });
    const entry3 = recordAdminAuditEvent({ action: "Thử lỗi async", actorEmail: ADMIN.email });
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.ok(entry3.id.startsWith("audit_"));
    assert.equal(listAdminAuditEvents().length, 3);
  });

  test("getAdminOverviewForUser gộp nhật ký từ queryAdminAuditEvents giả và tự fallback về RAM khi query lỗi", async () => {
    const ramEntry = recordAdminAuditEvent({
      action: "Sự kiện mới trong RAM", actorEmail: ADMIN.email,
      targetLabel: "bacsi2@demo.local", tone: "ok", createdAt: "2026-12-17T09:10:00.000Z",
    });
    const baseUsersDeps = {
      queryAdminUsersAndSessions: async () => ({
        users: [{ id: ADMIN.id, name: "Admin", email: ADMIN.email, role: "admin", emailVerified: true }],
        sessions: [],
      }),
    };

    const okRes = await getAdminOverviewForUser({
      actor: ADMIN,
      deps: {
        ...baseUsersDeps,
        queryAdminAuditEvents: async () => [
          ramEntry,
          {
            id: "audit_persisted_old", category: "admin", action: "Sự kiện trước khi restart",
            actorEmail: ADMIN.email, actorRole: "admin", targetLabel: "bacsi1@demo.local",
            detail: "Vẫn còn sau khi restart", tone: "info", createdAt: "2026-12-17T08:00:00.000Z",
          },
        ],
      },
    });
    assert.equal(okRes.status, 200);
    assert.deepEqual(okRes.body.accessLogs.map((x) => x.id), [ramEntry.id, "audit_persisted_old"]);

    const fallbackRes = await getAdminOverviewForUser({
      actor: ADMIN,
      deps: { ...baseUsersDeps, queryAdminAuditEvents: async () => { throw new Error("PostgreSQL tạm dừng"); } },
    });
    assert.equal(fallbackRes.status, 200);
    assert.deepEqual(fallbackRes.body.accessLogs.map((x) => x.id), [ramEntry.id]);

    const noDbDepLogs = await loadMergedAdminAccessLogs({ deps: {}, ramAuditEvents: [ramEntry], sessionLogs: [] });
    assert.equal(noDbDepLogs.length, 1);
  });

  test("kiểm tra tĩnh: cô lập import audit-persist chỉ ở tầng app/ và mọi file T14 đều < 200 dòng", () => {
    for (const rel of ["lib/admin/audit-memory.js", "lib/admin/admin-service.js", "lib/admin/audit-merge.js"]) {
      const src = readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
      assert.equal(src.includes("audit-persist"), false, `Không được import audit-persist trong ${rel}`);
    }
    for (const rel of ["app/admin/page.js", "app/api/admin/overview/route.js", "app/api/admin/users/route.js"]) {
      const src = readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
      assert.equal(src.includes("@/lib/admin/audit-persist"), true, `Thiếu nạp audit-persist trong ${rel}`);
    }
    for (const rel of T14_CHECKED_FILES) {
      const lines = readFileSync(new URL(`../${rel}`, import.meta.url), "utf8").split(/\r?\n/).length;
      assert.ok(lines < 200, `Vượt 200 dòng (${lines}): ${rel}`);
    }
  });
});
