// Kiểm thử hàm thuần về nhịp dọn và nhịp báo lỗi của nhật ký quản trị (không nạp database).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  AUDIT_FAILURE_LOG_INTERVAL_MS,
  AUDIT_PRUNE_INTERVAL_MS,
  AUDIT_RETENTION_DAYS,
  getAuditRetentionCutoff,
  hasIntervalElapsed,
  shouldLogAuditFailure,
  shouldPruneAuditLog,
} from "../lib/admin/audit-retention.js";

describe("nhịp dọn và nhịp báo lỗi nhật ký quản trị", () => {
  test("hasIntervalElapsed: chưa có mốc trước, mốc không hợp lệ hoặc đồng hồ lùi thì coi là đã đủ", () => {
    for (const last of [undefined, null, "x", Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.equal(hasIntervalElapsed(last, 1_000, 500), true, `sai với ${String(last)}`);
    }
    assert.equal(hasIntervalElapsed(5_000, 1_000, 500), true);
  });

  test("hasIntervalElapsed: đúng biên, chưa đủ thì false, đủ hoặc quá thì true", () => {
    assert.equal(hasIntervalElapsed(1_000, 1_499, 500), false);
    assert.equal(hasIntervalElapsed(1_000, 1_500, 500), true);
    assert.equal(hasIntervalElapsed(1_000, 9_000, 500), true);
  });

  test("shouldPruneAuditLog chỉ dọn tối đa 1 lần mỗi giờ", () => {
    const start = 1_700_000_000_000;
    assert.equal(shouldPruneAuditLog(undefined, start), true);
    assert.equal(shouldPruneAuditLog(start, start + 1_000), false);
    assert.equal(shouldPruneAuditLog(start, start + AUDIT_PRUNE_INTERVAL_MS - 1), false);
    assert.equal(shouldPruneAuditLog(start, start + AUDIT_PRUNE_INTERVAL_MS), true);
  });

  test("shouldLogAuditFailure chỉ báo lỗi tối đa 1 lần mỗi phút", () => {
    const start = 1_700_000_000_000;
    assert.equal(shouldLogAuditFailure(undefined, start), true);
    assert.equal(shouldLogAuditFailure(start, start + 5_000), false);
    assert.equal(shouldLogAuditFailure(start, start + AUDIT_FAILURE_LOG_INTERVAL_MS), true);
  });

  test("getAuditRetentionCutoff lùi đúng 90 ngày và nhận số ngày tùy chọn", () => {
    const now = Date.UTC(2026, 11, 17);
    assert.equal(AUDIT_RETENTION_DAYS, 90);
    assert.equal(getAuditRetentionCutoff(now).getTime(), now - 90 * 24 * 60 * 60 * 1000);
    assert.equal(getAuditRetentionCutoff(now, 1).getTime(), now - 24 * 60 * 60 * 1000);
  });
});
