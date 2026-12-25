// Kiểm thử kho lưu tạm 72 giờ: mã hóa AES-256-GCM, TTL, phân quyền, kiểm tra đầu vào, hết hạn, lỗi DB và quét tĩnh.
// Dùng kho lưu giả trong bộ nhớ, không chạm PostgreSQL thật khi chạy node --test.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { TEMP_SOURCE_MAX_FILE_BYTES, TEMP_SOURCE_MAX_TRANSCRIPT_BYTES, TEMP_SOURCE_TTL_MS, resolveTempSourceTtlMs } from "../lib/temp-sources/constants.js";
import { buildTempSourceAad, decryptBytes, encryptBytes } from "../lib/temp-sources/crypto.js";
import { deleteTempSources, listTempSources, readTempSources, saveTempSource } from "../lib/temp-sources/temp-service.js";

const DOCTOR1 = { id: "user_bacsi1_demo", role: "doctor" };
const ADMIN = { id: "user_admin_demo", role: "admin" };
const VALID_ENV = { TEMP_SOURCE_KEY: randomBytes(32).toString("base64") };
const BASE_AAD = { userId: DOCTOR1.id, caseId: "CA-001", kind: "ghi_chu", seq: 0, mime: "image/jpeg" };

// Kho lưu giả trong bộ nhớ theo (userId, caseId, kind, seq), ghi nhận thứ tự lời gọi để kiểm chứng
function makeStore({ purgeError = null, extraRows = [] } = {}) {
  const rows = new Map();
  const calls = [];
  let lastUpsert = null;
  const key = (a) => `${a.userId}|${a.caseId}|${a.kind}|${a.seq}`;

  return {
    rows,
    calls,
    get lastUpsert() { return lastUpsert; },
    async upsertSource(a) {
      calls.push("upsert");
      lastUpsert = a;
      const expiresAt = new Date(Date.now() + 60_000);
      rows.set(key(a), { ...a, byteSize: a.bytes.byteLength, expiresAt });
      for (const [k, v] of rows.entries()) {
        if (v.userId === a.userId && v.caseId === a.caseId && v.kind === a.kind && v.seq >= a.fileCount) rows.delete(k);
      }
      return { expiresAt };
    },
    async listSources({ userId, caseId }) {
      calls.push("list");
      return [...rows.values(), ...extraRows].filter((r) => r.userId === userId && r.caseId === caseId);
    },
    async readSources({ userId, caseId, kind }) {
      calls.push("read");
      return [...rows.values(), ...extraRows].filter((r) => r.userId === userId && r.caseId === caseId && r.kind === kind);
    },
    async deleteSourcesForCase({ userId, caseId }) {
      calls.push("delete");
      let count = 0;
      for (const [k, v] of rows.entries()) {
        if (v.userId === userId && v.caseId === caseId) { rows.delete(k); count += 1; }
      }
      return count;
    },
    async purgeExpired() {
      calls.push("purge");
      if (purgeError) throw purgeError;
      return 0;
    },
  };
}

describe("mã hóa và TTL kho lưu tạm", () => {
  test("mã hóa rồi giải mã đúng bytes; hai lần mã hóa cùng nội dung ra kết quả khác nhau", () => {
    const plain = Buffer.from("du-lieu-gia-ca-001", "utf8");
    const aad = buildTempSourceAad(BASE_AAD);
    const enc1 = encryptBytes(plain, { env: VALID_ENV, aad });
    const enc2 = encryptBytes(plain, { env: VALID_ENV, aad });
    assert.notDeepEqual(enc1, enc2);
    assert.deepEqual(decryptBytes(enc1, { env: VALID_ENV, aad }), plain);
    assert.deepEqual(decryptBytes(enc2, { env: VALID_ENV, aad }), plain);
  });

  test("đổi 1 byte ciphertext hoặc đổi bất kỳ trường nào trong AAD đều báo lỗi giải mã", () => {
    const aad = buildTempSourceAad(BASE_AAD);
    const enc = encryptBytes(Buffer.from("noi-dung-kiem-thu"), { env: VALID_ENV, aad });
    const tampered = Buffer.from(enc);
    tampered[tampered.length - 1] ^= 0x01;
    assert.throws(() => decryptBytes(tampered, { env: VALID_ENV, aad }), /giải mã/);
    assert.throws(() => decryptBytes(Buffer.alloc(27), { env: VALID_ENV, aad }), /giải mã/);

    const patches = [{ userId: "user_bacsi2_demo" }, { caseId: "CA-002" }, { kind: "phieu_xn" }, { seq: 1 }, { mime: "image/png" }];
    for (const patch of patches) {
      assert.throws(() => decryptBytes(enc, { env: VALID_ENV, aad: buildTempSourceAad({ ...BASE_AAD, ...patch }) }), /giải mã/);
    }
  });

  test("khóa thiếu, sai base64 hoặc sai độ dài báo lỗi cố định, không lộ giá trị khóa", () => {
    const aad = buildTempSourceAad(BASE_AAD);
    const badKeys = [undefined, "", "sai!base64!bi!mat!123456789012345678901234=", randomBytes(16).toString("base64"), randomBytes(33).toString("base64")];
    const messages = new Set();
    for (const bad of badKeys) {
      const env = bad === undefined ? {} : { TEMP_SOURCE_KEY: bad };
      assert.throws(() => encryptBytes(Buffer.from("x"), { env, aad }), (err) => {
        messages.add(err.message);
        if (bad) assert.ok(!err.message.includes(bad));
        return true;
      });
    }
    assert.equal(messages.size, 1);
  });

  test("TTL: giá trị không hợp lệ về 72 giờ; 2 phút có tác dụng ở dev, production luôn 72 giờ", () => {
    for (const raw of ["", "abc", "0", "-5", "1.5", "99999"]) {
      assert.equal(resolveTempSourceTtlMs({ NODE_ENV: "development", TEMP_SOURCE_TTL_MINUTES: raw }), TEMP_SOURCE_TTL_MS);
    }
    assert.equal(resolveTempSourceTtlMs({ NODE_ENV: "development", TEMP_SOURCE_TTL_MINUTES: "2" }), 2 * 60 * 1000);
    assert.equal(resolveTempSourceTtlMs({ NODE_ENV: "production", TEMP_SOURCE_TTL_MINUTES: "2" }), TEMP_SOURCE_TTL_MS);
  });
});

describe("nghiệp vụ kho lưu tạm (temp-service)", () => {
  const sampleBytes = new Uint8Array([1, 2, 3, 4]);

  test("bacsi1 lưu/liệt kê/đọc/xóa CA-001, truyền đúng fileCount; chặn CA-004, admin, 401, 404 không gọi store", async () => {
    const store = makeStore();
    const saved = await saveTempSource({ user: DOCTOR1, caseId: "CA-001", kind: "ghi_chu", seq: 0, fileCount: 3, mime: "image/jpeg", bytes: sampleBytes, store });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.saved, true);
    assert.equal(store.lastUpsert.fileCount, 3);

    assert.equal((await listTempSources({ user: DOCTOR1, caseId: "CA-001", store })).body.sources.length, 1);
    const read = await readTempSources({ user: DOCTOR1, caseId: "CA-001", kind: "ghi_chu", store });
    assert.equal(read.status, 200);
    assert.deepEqual(read.body.sources[0].bytes, sampleBytes);
    assert.equal((await deleteTempSources({ user: DOCTOR1, caseId: "CA-001", store })).body.deletedCount, 1);

    const blocked = makeStore();
    const cases = [[DOCTOR1, "CA-004", 403], [ADMIN, "CA-001", 403], [null, "CA-001", 401], [DOCTOR1, "CA-999", 404]];
    for (const [user, caseId, expected] of cases) {
      assert.equal((await saveTempSource({ user, caseId, kind: "ghi_chu", seq: 0, fileCount: 1, mime: "image/jpeg", bytes: sampleBytes, store: blocked })).status, expected);
      assert.equal((await listTempSources({ user, caseId, store: blocked })).status, expected);
      assert.equal((await readTempSources({ user, caseId, kind: "ghi_chu", store: blocked })).status, expected);
      assert.equal((await deleteTempSources({ user, caseId, store: blocked })).status, expected);
    }
    assert.equal(blocked.calls.length, 0);
  });

  test("kiểm tra đầu vào 400 và cho phép tệp đúng 5 MB", async () => {
    const store = makeStore();
    const base = { user: DOCTOR1, caseId: "CA-001", kind: "ghi_chu", seq: 0, fileCount: 1, mime: "image/jpeg", bytes: sampleBytes, store };
    const invalid = [
      { seq: 5, fileCount: 5 }, { fileCount: 6 }, { seq: 2, fileCount: 2 },
      { bytes: new Uint8Array(TEMP_SOURCE_MAX_FILE_BYTES + 1) },
      { kind: "loi_thoai", mime: "text/plain", bytes: new Uint8Array(TEMP_SOURCE_MAX_TRANSCRIPT_BYTES + 1) },
      { kind: "loi_thoai", mime: "text/plain", seq: 1, fileCount: 2 },
      { mime: "text/plain" }, { bytes: new Uint8Array(0) },
    ];
    for (const patch of invalid) {
      assert.equal((await saveTempSource({ ...base, ...patch })).status, 400);
    }
    assert.equal((await saveTempSource({ ...base, bytes: new Uint8Array(TEMP_SOURCE_MAX_FILE_BYTES) })).status, 200);
  });

  test("lọc bỏ dòng hết hạn, gọi purgeExpired trước list/read và list không trả bytes/data", async () => {
    const extraRows = [
      { userId: DOCTOR1.id, caseId: "CA-001", kind: "ghi_chu", seq: 0, mime: "image/jpeg", byteSize: 4, expiresAt: new Date(Date.now() - 1000), bytes: sampleBytes, data: sampleBytes },
      { userId: DOCTOR1.id, caseId: "CA-001", kind: "ghi_chu", seq: 1, mime: "image/png", byteSize: 4, expiresAt: new Date(Date.now() + 60_000), bytes: sampleBytes, data: sampleBytes },
    ];
    const store = makeStore({ extraRows });
    const listed = await listTempSources({ user: DOCTOR1, caseId: "CA-001", store });
    assert.equal(listed.body.sources.length, 1);
    assert.equal(listed.body.sources[0].seq, 1);
    assert.equal("bytes" in listed.body.sources[0], false);
    assert.equal("data" in listed.body.sources[0], false);

    const read = await readTempSources({ user: DOCTOR1, caseId: "CA-001", kind: "ghi_chu", store });
    assert.equal(read.body.sources.length, 1);
    assert.deepEqual(store.calls, ["purge", "list", "purge", "read"]);
  });

  test("purgeExpired lỗi trả 503, không gọi hàm đọc và không lộ thông điệp lỗi gốc", async () => {
    const store = makeStore({ purgeError: new Error("sql secret detail") });
    const listRes = await listTempSources({ user: DOCTOR1, caseId: "CA-001", store });
    const readRes = await readTempSources({ user: DOCTOR1, caseId: "CA-001", kind: "ghi_chu", store });
    assert.equal(listRes.status, 503);
    assert.equal(readRes.status, 503);
    assert.ok(!JSON.stringify(listRes.body).includes("sql secret detail"));
    assert.ok(!JSON.stringify(readRes.body).includes("sql secret detail"));
    assert.deepEqual(store.calls, ["purge", "purge"]);
  });

  test("quét tĩnh: không SQL now(), không console/writeFile, khóa userId+caseId, service không import DB", () => {
    const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
    const queries = read("lib/temp-sources/temp-queries.js");
    const service = read("lib/temp-sources/temp-service.js");
    assert.ok(!/\bnow\s*\(/i.test(queries));
    for (const file of [queries, service, read("lib/temp-sources/crypto.js"), read("lib/temp-sources/constants.js")]) {
      assert.ok(!/console\.|writeFile|createWriteStream/.test(file));
    }
    assert.equal((queries.match(/eq\(caseSourceTemp\.userId, userId\)/g) ?? []).length, 4);
    assert.equal((queries.match(/eq\(caseSourceTemp\.caseId, caseId\)/g) ?? []).length, 4);
    assert.ok(!/\.\.\/db|temp-queries/.test(service));
  });
});
