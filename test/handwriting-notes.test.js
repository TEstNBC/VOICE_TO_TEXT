// Kiểm thử lưu/mở/xóa văn bản chữ viết tay: phân quyền theo bác sĩ và theo ca, làm sạch dữ liệu, lỗi DB và quy tắc kiến trúc.
// Dùng kho lưu giả trong bộ nhớ, không chạm PostgreSQL thật khi chạy node --test.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  deleteHandwritingNote,
  loadHandwritingNote,
  saveHandwritingNote,
} from "../lib/handwriting-notes/notes-service.js";
import { NOTE_MAX_TEXT_LENGTH } from "../lib/handwriting-notes/constants.js";

const DOCTOR1 = { id: "user_bacsi1_demo", role: "doctor" };
const DOCTOR2 = { id: "user_bacsi2_demo", role: "doctor" };
const ADMIN = { id: "user_admin_demo", role: "admin" };

// Kho lưu giả khóa theo (userId, caseId) giống ràng buộc duy nhất của bảng thật
function makeStore({ failing = false } = {}) {
  const rows = new Map();
  const key = (a) => `${a.userId}|${a.caseId}`;
  const guardFail = () => { if (failing) throw new Error("db down"); };
  return {
    rows,
    async upsertHandwritingNote(a) { guardFail(); const updatedAt = new Date(1_800_000_000_000); rows.set(key(a), { ...a, updatedAt }); return { updatedAt }; },
    async findHandwritingNote(a) { guardFail(); return rows.get(key(a)) ?? null; },
    async removeHandwritingNote(a) { guardFail(); return rows.delete(key(a)) ? 1 : 0; },
  };
}

describe("lưu văn bản chữ viết tay", () => {
  test("bác sĩ lưu, mở, ghi đè và xóa bản của chính mình", async () => {
    const store = makeStore();
    const saved = await saveHandwritingNote({ user: DOCTOR1, body: { caseId: "CA-001", text: "  Mạch 78\r\n", fileCount: 2, provider: "Claude" }, store });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.saved, true);

    const loaded = await loadHandwritingNote({ user: DOCTOR1, caseId: "CA-001", store });
    assert.equal(loaded.body.note.text, "Mạch 78");
    assert.equal(loaded.body.note.fileCount, 2);
    assert.equal(loaded.body.note.provider, "claude");

    await saveHandwritingNote({ user: DOCTOR1, body: { caseId: "CA-001", text: "Bản mới" }, store });
    assert.equal(store.rows.size, 1);
    assert.equal((await loadHandwritingNote({ user: DOCTOR1, caseId: "CA-001", store })).body.note.text, "Bản mới");

    assert.equal((await deleteHandwritingNote({ user: DOCTOR1, body: { caseId: "CA-001" }, store })).body.deleted, true);
    assert.equal((await loadHandwritingNote({ user: DOCTOR1, caseId: "CA-001", store })).body.note, null);
  });

  test("chặn chưa đăng nhập (401), admin (403) và bác sĩ không phụ trách ca (403)", async () => {
    const store = makeStore();
    const body = { caseId: "CA-001", text: "x" };
    assert.equal((await saveHandwritingNote({ user: null, body, store })).status, 401);
    assert.equal((await saveHandwritingNote({ user: ADMIN, body, store })).status, 403);
    assert.equal((await loadHandwritingNote({ user: ADMIN, caseId: "CA-001", store })).status, 403);
    assert.equal((await saveHandwritingNote({ user: DOCTOR2, body, store })).status, 403);
    assert.equal((await loadHandwritingNote({ user: DOCTOR2, caseId: "CA-001", store })).status, 403);
    assert.equal((await deleteHandwritingNote({ user: DOCTOR2, body, store })).status, 403);
    assert.equal(store.rows.size, 0);
    assert.equal((await saveHandwritingNote({ user: DOCTOR1, body: { caseId: "CA-999", text: "x" }, store })).status, 404);
  });

  test("bản lưu của bác sĩ này không lộ cho bác sĩ khác dù cùng mã ca", async () => {
    const store = makeStore();
    await saveHandwritingNote({ user: DOCTOR1, body: { caseId: "CA-001", text: "Riêng bác sĩ 1" }, store });
    // Truy vấn của bác sĩ 2 khóa theo userId của họ nên không thấy bản của bác sĩ 1
    assert.equal(await store.findHandwritingNote({ userId: DOCTOR2.id, caseId: "CA-001" }), null);
  });

  test("từ chối văn bản rỗng, sai kiểu hoặc quá dài; làm sạch ký tự điều khiển; chuẩn hóa fileCount và provider", async () => {
    const store = makeStore();
    const save = (extra) => saveHandwritingNote({ user: DOCTOR1, body: { caseId: "CA-001", ...extra }, store });
    assert.equal((await save({ text: "   " })).status, 400);
    assert.equal((await save({ text: 123 })).status, 400);
    assert.equal((await save({ text: "a".repeat(NOTE_MAX_TEXT_LENGTH + 1) })).status, 400);
    assert.equal((await saveHandwritingNote({ user: DOCTOR1, body: { text: "x" }, store })).status, 400);

    assert.equal((await save({ text: "a".repeat(NOTE_MAX_TEXT_LENGTH) })).status, 200);
    await save({ text: "A\u0000B\u0007C\nD", fileCount: 99, provider: "<script>" });
    const row = store.rows.get(`${DOCTOR1.id}|CA-001`);
    assert.equal(row.text, "ABC\nD");
    assert.equal(row.fileCount, 5);
    assert.equal(row.provider, "");
  });

  test("lỗi database trả 503 chung, không lộ nội dung hay thông báo lỗi gốc", async () => {
    const store = makeStore({ failing: true });
    const res = await saveHandwritingNote({ user: DOCTOR1, body: { caseId: "CA-001", text: "Bí mật khám" }, store });
    assert.equal(res.status, 503);
    assert.ok(!JSON.stringify(res.body).includes("db down"));
    assert.ok(!JSON.stringify(res.body).includes("Bí mật"));
    assert.equal((await loadHandwritingNote({ user: DOCTOR1, caseId: "CA-001", store })).status, 503);
    assert.equal((await deleteHandwritingNote({ user: DOCTOR1, body: { caseId: "CA-001" }, store })).status, 503);
  });
});

describe("quy tắc kiến trúc của bảng handwriting_note", () => {
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

  test("mọi truy vấn khóa theo userId + caseId và không log nội dung", () => {
    const queries = read("lib/handwriting-notes/notes-queries.js");
    assert.equal((queries.match(/eq\(handwritingNote\.userId, userId\)/g) ?? []).length, 2);
    assert.ok(!/console\./.test(queries));
    assert.ok(!/console\./.test(read("lib/handwriting-notes/notes-service.js")));
    assert.ok(!/console\./.test(read("app/api/ghi-chu-viet-tay/route.js")));
  });

  test("route kiểm CSRF/đăng nhập trước khi đọc body và gắn no-store", () => {
    const route = read("app/api/ghi-chu-viet-tay/route.js");
    assert.ok(route.indexOf("validateAdminMutationHeaders(request") < route.indexOf("await getSessionUser("));
    assert.ok(route.indexOf("checkOcrDoctorAuth(user") < route.indexOf("await readBoundedAdminJsonBody("));
    assert.match(route, /Cache-Control": "no-store"/);
  });

  test("bảng chỉ lưu văn bản: không có cột chứa tệp hay tên tệp", () => {
    const schema = read("lib/db/schema.js").replace(/\r\n/g, "\n");
    const start = schema.indexOf('"handwriting_note"');
    const table = schema.slice(start, schema.indexOf("\n);", start));
    assert.ok(!/file_?name|bytes|blob|base64/i.test(table));
    assert.match(table, /onDelete: "cascade"/);
    assert.match(table, /uniqueIndex/);
  });
});
