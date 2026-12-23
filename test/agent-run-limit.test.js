// Test giới hạn 1 lượt chạy chuỗi agent đang chạy cho mỗi bác sĩ (lib/agents/run-limit.js)
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  RUN_LOCK_TTL_MS,
  resetRunLimitsForTest,
  tryAcquireRun,
} from "../lib/agents/run-limit.js";

beforeEach(() => {
  resetRunLimitsForTest();
});

test("lấy khóa lần đầu trả về hàm release", () => {
  const release = tryAcquireRun("u1", 1000);
  assert.equal(typeof release, "function");
});

test("cùng bác sĩ lấy khóa lần 2 khi lượt đầu chưa xong thì bị từ chối", () => {
  const release = tryAcquireRun("u1", 1000);
  assert.ok(release);
  assert.equal(tryAcquireRun("u1", 2000), null);
});

test("bác sĩ khác vẫn lấy được khóa riêng", () => {
  assert.ok(tryAcquireRun("u1", 1000));
  assert.ok(tryAcquireRun("u2", 1000));
});

test("sau khi release thì lấy lại được khóa", () => {
  const release = tryAcquireRun("u1", 1000);
  release();
  assert.ok(tryAcquireRun("u1", 1500));
});

test("khóa quá hạn tự coi như đã nhả", () => {
  assert.ok(tryAcquireRun("u1", 1000));
  assert.equal(tryAcquireRun("u1", 1000 + RUN_LOCK_TTL_MS - 1), null);
  assert.ok(tryAcquireRun("u1", 1000 + RUN_LOCK_TTL_MS));
});

test("release cũ không nhả khóa của lượt mới", () => {
  const oldRelease = tryAcquireRun("u1", 1000);
  // Lượt cũ quá hạn, lượt mới chiếm khóa
  const newRelease = tryAcquireRun("u1", 1000 + RUN_LOCK_TTL_MS);
  assert.ok(newRelease);
  oldRelease();
  assert.equal(tryAcquireRun("u1", 1000 + RUN_LOCK_TTL_MS + 10), null);
  newRelease();
  assert.ok(tryAcquireRun("u1", 1000 + RUN_LOCK_TTL_MS + 20));
});

test("gọi release nhiều lần không ảnh hưởng lượt sau", () => {
  const release = tryAcquireRun("u1", 1000);
  release();
  const next = tryAcquireRun("u1", 1100);
  assert.ok(next);
  release();
  assert.equal(tryAcquireRun("u1", 1200), null);
});

test("userId rỗng hoặc thiếu thì không cấp khóa", () => {
  assert.equal(tryAcquireRun("", 1000), null);
  assert.equal(tryAcquireRun(undefined, 1000), null);
  assert.equal(tryAcquireRun(null, 1000), null);
});

test("userId dạng số và chuỗi tương đương dùng chung khóa", () => {
  assert.ok(tryAcquireRun(42, 1000));
  assert.equal(tryAcquireRun("42", 1000), null);
});
