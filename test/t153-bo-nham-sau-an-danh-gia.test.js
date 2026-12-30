// T153: không chặn nhầm mốc thời gian sau ăn ("sau ăn cách 2 giờ") và "đánh giá sau 5, 10 phút".
// Dữ liệu giả CA-001.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { filterSingleLine } from "../lib/claude-draft/draft-line-filter.js";
import { isClaudeMoreBlocked } from "../lib/claude-draft/claude-extra-block-more.js";
import { normalizeNoAccent } from "../lib/merge/pii-and-rx-guard.js";
import { kept } from "./t150-helpers.js";

const bullet = (line) => `- ${line} [Nguồn: ghi chú]`;
const blocked = (line) => filterSingleLine(bullet(line), "sec2a") === null;

describe("T153 — không chặn nhầm mốc sau ăn và đánh giá sau ... phút", () => {
  const KEEP = [
    "Sau ăn cách 2 giờ",
    "Sau ăn cách 3 giờ",
    "Sau ăn cách 2 giờ, đánh giá sau 5, 10 phút",
    "Đánh giá sau 5, 10 phút",
    "Sau khi ăn cách 3 giờ",
  ];

  test("giữ nguyên dòng hợp lệ (thường, IN HOA, không dấu)", () => {
    for (const line of KEEP) {
      assert.equal(blocked(line), false, line);
      assert.equal(blocked(line.toUpperCase()), false, line.toUpperCase());
      assert.equal(isClaudeMoreBlocked(normalizeNoAccent(line)), false, line);
    }
    assert.deepEqual(kept(["Sau ăn cách 2 giờ"]), [true]);
    assert.deepEqual(kept(["Đánh giá sau 5, 10 phút"]), [true]);
  });

  test("vẫn chặn tần suất dùng thuốc cách N giờ", () => {
    for (const line of [
      "Cách 8 giờ",
      "Amoxicillin cách 8 giờ",
      "Uống cách 8 giờ",
      "Paracetamol cách mỗi 8 giờ",
      "Sau ăn uống cách 8 giờ",
    ]) {
      assert.equal(blocked(line), true, line);
    }
    assert.equal(isClaudeMoreBlocked("amoxicillin cach 8 gio"), true);
  });
});
