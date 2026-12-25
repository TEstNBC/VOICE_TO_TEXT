// Kiểm câu SQL thật của bảng hsba_draft bằng pool giả (không chạm PostgreSQL) và quét tĩnh route /api/nhap-claude.

import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const queries = [];
let nextRows = [];

// Drizzle nhận ra pool qua tên lớp có chữ "Pool" rồi gửi truy vấn qua query()
class FakePool {
  async query(config, params) {
    const text = (typeof config === "string" ? config : config.text).toLowerCase();
    const values = params ?? config.values ?? [];
    queries.push({ text, params: values });
    const rawRows = nextRows;
    nextRows = [];
    const rows =
      typeof config === "object" && config.rowMode === "array"
        ? rawRows.map((row) => (Array.isArray(row) ? row : Object.values(row)))
        : rawRows;
    return { rows, rowCount: rows.length };
  }

  async connect() {
    return { query: (...args) => this.query(...args), release() {} };
  }
}

globalThis.__troLyBacSiPgPool = new FakePool();
process.env.TEMP_SOURCE_KEY = randomBytes(32).toString("base64");
const { claudeDraftStore } = await import("../lib/claude-draft/draft-queries.js");
const schema = await import("../lib/db/schema.js");

const SCOPE = { userId: "user_bacsi1_demo", caseId: "CA-001" };
const where = (query) => query.text.slice(query.text.lastIndexOf(" where "));

// Mọi câu lệnh theo ca phải khóa cả user_id lẫn case_id nối bằng AND
function assertScoped(query) {
  const clause = where(query);
  assert.match(clause, /"user_id" = \$\d+/);
  assert.match(clause, /"case_id" = \$\d+/);
  assert.doesNotMatch(clause, / or /);
  assert.ok(query.params.includes(SCOPE.userId) && query.params.includes(SCOPE.caseId));
}

describe("SQL của bảng hsba_draft (draft-queries)", () => {
  beforeEach(() => {
    queries.length = 0;
    nextRows = [];
  });

  test("lưu bản nháp: cột draft đã mã hóa, ghi đè đổi id và đặt lại cho_duyet", async () => {
    const payload = { banNhap: "noi-dung-ban-nhap-gia", choChuaChac: [], canhBao: [] };
    const first = await claudeDraftStore.upsertDraft({ ...SCOPE, payload });
    const second = await claudeDraftStore.upsertDraft({ ...SCOPE, payload });

    assert.match(first.id, /^hd_/);
    assert.notEqual(first.id, second.id);

    const insert = queries[0];
    assert.match(insert.text, /on conflict \("user_id","case_id"\) do update set "id" = \$/);
    assert.match(insert.text, /"status" = \$/);
    assert.match(insert.text, /do update set [^;]*"expires_at" = \$/);
    const buffers = insert.params.filter((p) => Buffer.isBuffer(p));
    assert.ok(buffers.length > 0 && buffers.every((b) => !b.includes(Buffer.from(payload.banNhap))));
  });

  test("đọc, cập nhật trạng thái và xóa đều khóa user_id + case_id; mốc giờ từ Node", async () => {
    await claudeDraftStore.readDraft(SCOPE);
    await claudeDraftStore.updateStatus({ ...SCOPE, id: "hd_1", status: "da_nhan" });
    await claudeDraftStore.deleteDraft({ ...SCOPE, id: "hd_1" });
    await claudeDraftStore.deleteDraft(SCOPE);
    await claudeDraftStore.purgeExpiredDrafts();

    const [readQ, updateQ, delWithIdQ, delCaseQ, purgeQ] = queries;
    for (const q of [readQ, updateQ, delWithIdQ, delCaseQ]) assertScoped(q);

    assert.match(where(readQ), /"expires_at" > \$\d+/);
    assert.doesNotMatch(where(readQ), /"status"/); // bản da_nhan vẫn phải đọc ra
    assert.match(where(updateQ), /"id" = \$\d+/);
    assert.match(where(updateQ), /"expires_at" > \$\d+/);
    assert.match(where(updateQ), /"status" in \(\$\d+, \$\d+\)/);

    assert.match(where(delWithIdQ), /"id" = \$\d+/);
    assert.doesNotMatch(where(delCaseQ), /"id" = \$\d+/);

    assert.match(where(purgeQ), /"expires_at" <= \$1/);
    assert.equal(purgeQ.params.length, 1);

    for (const q of queries) assert.doesNotMatch(q.text, /now\(|current_timestamp/);
  });

  test("đọc lại và giải mã đúng bản nháp đã mã hóa từ DB", async () => {
    const payload = { banNhap: "ban-nhap-mau-10⁹/L", choChuaChac: ["[? ]"], canhBao: ["Luu y"] };
    const { id, expiresAt } = await claudeDraftStore.upsertDraft({ ...SCOPE, payload });
    const encrypted = queries[0].params.find((p) => Buffer.isBuffer(p));

    nextRows = [{
      id, status: "cho_duyet", draft: encrypted,
      created_at: new Date(), expires_at: expiresAt,
    }];
    const loaded = await claudeDraftStore.readDraft(SCOPE);
    assert.equal(loaded.id, id);
    assert.equal(loaded.banNhap, payload.banNhap);
    assert.deepEqual(loaded.choChuaChac, payload.choChuaChac);
    assert.deepEqual(loaded.canhBao, payload.canhBao);
  });
});

describe("kiểm tĩnh route /api/nhap-claude, service và schema đã tách", () => {
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

  test("route không có POST/PUT, không import saveClaudeDraft, không checkAiApiMode, đúng thứ tự bảo vệ", () => {
    const route = read("app/api/nhap-claude/route.js");
    assert.doesNotMatch(route, /\bexport\s+async\s+function\s+(?:POST|PUT)\b/);
    // Bỏ comment rồi cấm mọi chữ POST/PUT (bắt cả export const POST = ..., export { x as PUT })
    const code = route.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    assert.doesNotMatch(code, /\b(?:POST|PUT)\b/);
    assert.deepEqual([...code.matchAll(/\bexport\s+(?:async\s+)?function\s+(\w+)/g)].map((m) => m[1]).sort(), ["DELETE", "GET", "PATCH"]);
    assert.equal(route.includes("saveClaudeDraft"), false);
    assert.equal(route.includes("checkAiApiMode"), false);
    assert.ok(route.includes('"Cache-Control": "no-store"'));
    assert.doesNotMatch(route, /\bcatch\s*\(/);

    assert.ok(
      route.indexOf("validateAdminMutationHeaders(") < route.indexOf("getSessionUser(") &&
      route.indexOf("getSessionUser(") < route.indexOf("readBoundedAdminJsonBody(")
    );
  });

  test("draft-service không import DB; schema.js xuất đủ bảng cũ và hsbaDraft", () => {
    const service = read("lib/claude-draft/draft-service.js");
    assert.doesNotMatch(service, /\.\.\/db|draft-queries/);
    for (const key of ["user", "session", "handwritingNote", "caseSourceTemp", "hsbaDraft"]) {
      assert.ok(schema[key], `schema.js thiếu bảng ${key}`);
    }
  });
});
