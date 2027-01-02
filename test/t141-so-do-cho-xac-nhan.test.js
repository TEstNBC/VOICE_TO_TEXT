// Kiểm thử T141: số nghe được chờ xác nhận không bị ẩn trong khối "Số đo" thu gọn trên màn nhỏ.

import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { getSourceStatusToneClass } from "../lib/doctor-workspace-helpers.js";
import { getMeasuresPanelStatus } from "../lib/measures/panel-status.js";
import { buildSpokenSuggestions } from "../lib/measures/spoken-suggestions.js";

const read = (path) => fs.readFileSync(`components/${path}.js`, "utf8");

test("T141: câu nói có huyết áp hai tay thì khối phải mở và báo chờ xác nhận", () => {
  const pending = buildSpokenSuggestions("huyết áp tay trái 128 trên 82, tay phải 130 trên 84", null);
  assert.equal(pending.length, 2);
  const status = getMeasuresPanelStatus({ pendingCount: pending.length });
  assert.deepEqual(status, { statusText: "Chờ xác nhận số nghe được", needsAttention: true });
  assert.equal(getSourceStatusToneClass(status.statusText), "text-alert-ink");
});

test("T141: số chờ xác nhận được báo trước, rồi tới số lệch, rồi trạng thái thường", () => {
  assert.equal(getMeasuresPanelStatus({ pendingCount: 1, conflictCount: 2, hasAny: true }).statusText, "Chờ xác nhận số nghe được");
  const conflict = getMeasuresPanelStatus({ conflictCount: 1, hasAny: true });
  assert.deepEqual(conflict, { statusText: "Đang có số lệch", needsAttention: true });
  assert.equal(getSourceStatusToneClass(conflict.statusText), "text-alert-ink");
  assert.deepEqual(getMeasuresPanelStatus({ hasAny: true }), { statusText: "Đã có số", needsAttention: false });
  assert.deepEqual(getMeasuresPanelStatus(), { statusText: "Chưa nhập", needsAttention: false });
});

test("T141: nối dây khối Số đo và khung thẻ", () => {
  const panel = read("doctor/measures-panel");
  assert.match(panel, /pendingCount:\s*visibleSuggestions\.length/);
  assert.match(panel, /conflictCount:\s*conflicts\.length/);
  assert.match(panel, /forceOpen=\{status\.needsAttention\}/);
  const card = read("ui/source-card");
  // Khối ở lại trạng thái mở sau khi xác nhận xong, tiêu điểm không rơi vào ô ẩn
  assert.match(card, /if \(forceOpen && !isOpen\) setIsOpen\(true\)/);
  assert.match(card, /aria-label=\{[^}]*(mục)/);
});
