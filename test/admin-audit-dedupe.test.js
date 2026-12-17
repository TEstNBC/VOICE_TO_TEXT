// Kiểm thử chống ghi đôi sự kiện trong nhật ký quản trị (cửa sổ ngắn hạn 3 giây trong RAM).
// Chạy độc lập bằng node --test, không chạm cơ sở dữ liệu hay chờ setTimeout dài.

import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  AUDIT_DEDUPE_WINDOW_MS,
  clearAdminAuditEventsForTest,
  listAdminAuditEvents,
  recordAdminAuditEvent,
  setAdminAuditPersister,
} from "../lib/admin/audit-memory.js";

const BASE_EVENT = {
  action: "access_denied",
  actorEmail: "bacsi1@demo.local",
  targetLabel: "GET /admin",
  detail: "Từ chối truy cập trang quản trị từ tài khoản không phải admin",
  tone: "alert",
};

describe("chống ghi đôi sự kiện nhật ký quản trị", () => {
  beforeEach(() => clearAdminAuditEventsForTest());

  test("ghi hai lần liên tiếp cùng nội dung chỉ lưu 1 bản ghi và trả về cùng id", () => {
    const start = 1_700_000_000_000;
    const first = recordAdminAuditEvent({ ...BASE_EVENT, now: start });
    const second = recordAdminAuditEvent({ ...BASE_EVENT, now: start + 15 });

    const events = listAdminAuditEvents();
    assert.equal(events.length, 1);
    assert.equal(second.id, first.id);
    assert.strictEqual(second, first);

    // Kể cả khi đầu vào có khoảng trắng thừa hoặc ký tự điều khiển mà sau khi làm sạch cho ra cùng nội dung
    const dirtyDuplicate = recordAdminAuditEvent({
      ...BASE_EVENT,
      action: "  access_denied\n",
      actorEmail: ` ${BASE_EVENT.actorEmail}\u0000 `,
      targetLabel: " GET /admin ",
      detail: ` ${BASE_EVENT.detail}\t`,
      now: start + 500,
    });
    assert.equal(listAdminAuditEvents().length, 1);
    assert.equal(dirtyDuplicate.id, first.id);
  });

  test("cùng action nhưng khác actorEmail, targetLabel hoặc detail thì ghi đủ 2 bản ghi", () => {
    const start = 1_700_000_010_000;

    // Khác actorEmail
    const byDoctor1 = recordAdminAuditEvent({ ...BASE_EVENT, now: start });
    const byDoctor2 = recordAdminAuditEvent({
      ...BASE_EVENT,
      actorEmail: "bacsi2@demo.local",
      now: start + 10,
    });
    assert.equal(listAdminAuditEvents().length, 2);
    assert.notEqual(byDoctor2.id, byDoctor1.id);

    // Khác targetLabel
    clearAdminAuditEventsForTest();
    const targetPage = recordAdminAuditEvent({ ...BASE_EVENT, now: start });
    const targetApi = recordAdminAuditEvent({
      ...BASE_EVENT,
      targetLabel: "POST /api/admin/users",
      now: start + 10,
    });
    assert.equal(listAdminAuditEvents().length, 2);
    assert.notEqual(targetApi.id, targetPage.id);

    // Khác detail
    clearAdminAuditEventsForTest();
    const detail1 = recordAdminAuditEvent({ ...BASE_EVENT, now: start });
    const detail2 = recordAdminAuditEvent({
      ...BASE_EVENT,
      detail: "Tài khoản không có quyền Quản trị viên (HTTP 403)",
      now: start + 10,
    });
    assert.equal(listAdminAuditEvents().length, 2);
    assert.notEqual(detail2.id, detail1.id);
  });

  test("sau khi hết cửa sổ 3 giây thì ghi được bản ghi mới và dọn khóa quá hạn", () => {
    const start = 1_700_000_020_000;
    const first = recordAdminAuditEvent({ ...BASE_EVENT, now: start });

    // Sát biên trong cửa sổ (2999ms): vẫn bị coi là trùng
    const stillDuplicate = recordAdminAuditEvent({
      ...BASE_EVENT,
      now: start + AUDIT_DEDUPE_WINDOW_MS - 1,
    });
    assert.equal(listAdminAuditEvents().length, 1);
    assert.equal(stillDuplicate.id, first.id);

    // Đúng mốc 3000ms: đã hết cửa sổ, ghi bản ghi mới với id mới
    const afterWindow = recordAdminAuditEvent({
      ...BASE_EVENT,
      now: start + AUDIT_DEDUPE_WINDOW_MS,
    });
    assert.equal(listAdminAuditEvents().length, 2);
    assert.notEqual(afterWindow.id, first.id);

    // Ghi thêm sự kiện khác sau hơn 3 giây để xác nhận khóa cũ trong Map được dọn sạch
    recordAdminAuditEvent({
      ...BASE_EVENT,
      action: "other_event",
      now: start + AUDIT_DEDUPE_WINDOW_MS * 3,
    });
    assert.equal(globalThis.__troLyBacSiAdminAuditDedupe.size, 1);
  });

  test("truyền createdAt cách nhau quá 3 giây cũng ghi đủ 2 bản ghi", () => {
    const first = recordAdminAuditEvent({
      ...BASE_EVENT,
      createdAt: "2026-12-17T08:00:00.000Z",
    });
    const second = recordAdminAuditEvent({
      ...BASE_EVENT,
      createdAt: "2026-12-17T08:00:04.000Z",
    });
    assert.equal(listAdminAuditEvents().length, 2);
    assert.notEqual(second.id, first.id);
  });

  test("sau clearAdminAuditEventsForTest() có thể ghi lại cùng nội dung ngay lập tức", () => {
    const start = 1_700_000_030_000;
    const first = recordAdminAuditEvent({ ...BASE_EVENT, now: start });
    assert.equal(listAdminAuditEvents().length, 1);

    clearAdminAuditEventsForTest();
    assert.equal(listAdminAuditEvents().length, 0);
    assert.equal(globalThis.__troLyBacSiAdminAuditDedupe.size, 0);

    const afterClear = recordAdminAuditEvent({ ...BASE_EVENT, now: start });
    assert.equal(listAdminAuditEvents().length, 1);
    assert.equal(afterClear.action, first.action);
  });

  test("thao tác quản trị (tone info/ok) giống hệt nhau trong 3 giây vẫn ghi đủ, không bị chống trùng", () => {
    const start = 1_700_000_035_000;
    const adminEvent = {
      action: "Đổi vai trò tài khoản",
      actorEmail: "admin@demo.local",
      targetLabel: "bacsi2@demo.local",
      detail: "Chuyển sang Bác sĩ, thu hồi 0 phiên",
    };
    for (const tone of ["info", "ok"]) {
      clearAdminAuditEventsForTest();
      const first = recordAdminAuditEvent({ ...adminEvent, tone, now: start });
      const second = recordAdminAuditEvent({ ...adminEvent, tone, now: start + 5 });
      assert.notEqual(second.id, first.id, `tone ${tone} bị nuốt nhầm`);
      assert.equal(listAdminAuditEvents().length, 2);
    }
    assert.equal(globalThis.__troLyBacSiAdminAuditDedupe.size, 0);
  });

  test("sự kiện trùng không gọi lại người ghi bền xuống database, sự kiện mới thì có", async () => {
    const persisted = [];
    setAdminAuditPersister(async (entry) => { persisted.push(entry.id); });
    const start = 1_700_000_040_000;

    const first = recordAdminAuditEvent({ ...BASE_EVENT, now: start });
    const duplicate = recordAdminAuditEvent({ ...BASE_EVENT, now: start + 4 });
    const other = recordAdminAuditEvent({ ...BASE_EVENT, targetLabel: "POST /api/admin/users", now: start + 8 });
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(duplicate.id, first.id);
    assert.deepEqual(persisted, [first.id, other.id]);
  });

  test("id có đoạn ngẫu nhiên: hai tiến trình cùng mili giây và cùng số thứ tự vẫn ra id khác nhau", () => {
    const start = 1_700_000_050_000;
    const ids = new Set();
    for (let i = 0; i < 50; i += 1) {
      clearAdminAuditEventsForTest(); // đặt lại bộ đếm nextSeq như một tiến trình mới
      const entry = recordAdminAuditEvent({ ...BASE_EVENT, now: start });
      assert.match(entry.id, new RegExp(`^audit_${start}_1_[0-9a-f]{8}$`), `sai định dạng id: ${entry.id}`);
      ids.add(entry.id);
    }
    assert.equal(ids.size, 50, "id bị trùng giữa các tiến trình giả lập");
  });
});
