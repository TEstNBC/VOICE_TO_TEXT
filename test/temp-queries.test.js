// Kiểm câu SQL thật của kho lưu tạm bằng pool giả (không chạm PostgreSQL): khóa theo bác sĩ + ca, so hạn, dọn seq thừa.

import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

const queries = [];

// Drizzle nhận ra pool qua tên lớp có chữ "Pool" rồi gọi connect() khi mở transaction
class FakePool {
  async query(config, params) {
    queries.push({ text: (typeof config === "string" ? config : config.text).toLowerCase(), params: params ?? config.values ?? [] });
    return { rows: [], rowCount: 0 };
  }

  async connect() {
    return { query: (...args) => this.query(...args), release() {} };
  }
}

globalThis.__troLyBacSiPgPool = new FakePool();
process.env.TEMP_SOURCE_KEY = randomBytes(32).toString("base64");
const { tempSourceStore } = await import("../lib/temp-sources/temp-queries.js");

const SCOPE = { userId: "user_bacsi1_demo", caseId: "CA-001" };
const find = (prefix) => queries.find((query) => query.text.startsWith(prefix));
const where = (query) => query.text.slice(query.text.lastIndexOf(" where "));

// Mọi điều kiện phải nối bằng AND và có đủ bác sĩ + ca
function assertScoped(query) {
  const clause = where(query);
  assert.match(clause, /"user_id" = \$\d+/);
  assert.match(clause, /"case_id" = \$\d+/);
  assert.doesNotMatch(clause, / or /);
  assert.ok(query.params.includes(SCOPE.userId) && query.params.includes(SCOPE.caseId));
}

describe("SQL của kho lưu tạm", () => {
  beforeEach(() => {
    queries.length = 0;
  });

  test("lưu: nội dung đã mã hóa, chạy trong transaction, xóa seq >= fileCount đúng loại", async () => {
    const bytes = Buffer.from("noi-dung-gia-de-kiem-thu");
    await tempSourceStore.upsertSource({ ...SCOPE, kind: "ghi_chu", seq: 1, fileCount: 2, mime: "image/png", bytes });
    assert.deepEqual([queries[0].text, queries.at(-1).text], ["begin", "commit"]);

    const insert = find("insert");
    assert.match(insert.text, /on conflict \("user_id","case_id","kind","seq"\) do update/);
    const stored = insert.params.filter((param) => Buffer.isBuffer(param));
    assert.ok(stored.length > 0 && stored.every((param) => !param.includes(bytes)));

    const cleanup = find("delete");
    assertScoped(cleanup);
    assert.match(where(cleanup), /"kind" = \$\d+/);
    assert.match(where(cleanup), /"seq" >= \$\d+/);
    assert.deepEqual(cleanup.params, [SCOPE.userId, SCOPE.caseId, "ghi_chu", 2]);
  });

  test("liệt kê và đọc: chỉ bản còn hạn của đúng bác sĩ + ca; liệt kê không lấy cột data", async () => {
    await tempSourceStore.listSources(SCOPE);
    await tempSourceStore.readSources({ ...SCOPE, kind: "phieu_xn" });
    const [list, read] = queries;
    for (const query of [list, read]) {
      assertScoped(query);
      assert.match(where(query), /"expires_at" > \$\d+/);
    }
    assert.doesNotMatch(list.text, /"data"/);
    assert.ok(read.params.includes("phieu_xn"));
  });

  test("xóa theo ca khóa đúng bác sĩ + ca; dọn quá hạn chỉ xóa bản đã hết hạn", async () => {
    await tempSourceStore.deleteSourcesForCase(SCOPE);
    assertScoped(queries[0]);

    await tempSourceStore.purgeExpired();
    assert.match(where(queries[1]), /"expires_at" <= \$1/);
    assert.equal(queries[1].params.length, 1);
  });

  test("mốc giờ luôn là tham số từ Node, không dùng giờ của database", async () => {
    await tempSourceStore.listSources(SCOPE);
    await tempSourceStore.purgeExpired();
    for (const query of queries) assert.doesNotMatch(query.text, /now\(|current_timestamp/);
  });
});
