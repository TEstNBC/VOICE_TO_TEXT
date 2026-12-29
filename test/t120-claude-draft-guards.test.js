// T120 (phần A): test trực tiếp bộ chặn dấu "_" thay dấu cách và bộ bỏ cặp dòng bị chặn của nháp Claude.
// Chỉ dữ liệu giả, không gọi mạng, không đọc .env.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  applyUnderscoreGuard,
  isBlockedAsUnderscoreSpace,
  isItemBlockedAsUnderscoreSpace,
  isPairBlockedAsUnderscoreSpace,
} from "../lib/claude-draft/underscore-guard.js";
import { dropBlockedPairs, isRelaxedLine } from "../lib/claude-draft/drop-blocked-pairs.js";

const bullet = (line) => `- ${line} [Nguồn: ghi âm]`;
const kept = (text, extra = {}) => ({ kind: "kept", text, ...extra });
const kinds = (entries) => entries.map((entry) => entry.kind);

describe("T120 — underscore-guard", () => {
  test("dòng đơn lách bằng '_' bị chặn", () => {
    for (const line of ["Amlodipin_5mg", "Amoxicillin_3_lần", "Kê_đơn:_amoxicillin"]) {
      assert.equal(isBlockedAsUnderscoreSpace(bullet(line), "sec2a"), true, line);
    }
  });

  test("dòng chỉ bị chặn SAU khi thay '_' bằng dấu cách (luật thường không thấy)", () => {
    // Bản gốc có '_' lọt luật thường; bản thay '_' bằng dấu cách mới bị chặn: đây là chính việc bước này làm
    assert.equal(isBlockedAsUnderscoreSpace(bullet("Chẩn_đoán:_viêm_phổi"), "sec2a"), true);
    assert.equal(isBlockedAsUnderscoreSpace(bullet("Chẩn đoán: viêm phổi"), "sec2a"), false);
  });

  test("dòng không có '_' hoặc có '_' nhưng vô hại thì không bị chặn thêm", () => {
    // Dòng "Amlodipin 5mg" có thể bị luật cũ chặn, nhưng bước '_' chỉ xét dòng có dấu '_'
    assert.equal(isBlockedAsUnderscoreSpace(bullet("Amlodipin 5mg"), "sec2a"), false);
    assert.equal(isBlockedAsUnderscoreSpace(bullet("Ho 3 ngày"), "sec2a"), false);
    assert.equal(isBlockedAsUnderscoreSpace(bullet("Đau_đầu 3 ngày"), "sec2a"), false);
  });

  test("cặp dòng liền nhau lách bằng '_' bị chặn; cặp vô hại hoặc không có '_' thì không", () => {
    assert.equal(isPairBlockedAsUnderscoreSpace(bullet("Amlodipin_buổi_sáng"), bullet("5mg")), true);
    assert.equal(isPairBlockedAsUnderscoreSpace(bullet("Ho"), bullet("sốt")), false);
    // Không có '_' ở cả hai dòng: trả false ngay dù luật thường có thể chặn
    assert.equal(isPairBlockedAsUnderscoreSpace(bullet("Amlodipin buổi sáng"), bullet("5mg")), false);
  });

  test("mục choChuaChac/canhBao", () => {
    assert.equal(isItemBlockedAsUnderscoreSpace("Amlodipin_5mg"), true);
    assert.equal(isItemBlockedAsUnderscoreSpace("Ho_3_ngày"), false);
    assert.equal(isItemBlockedAsUnderscoreSpace("Ho 3 ngày"), false);
  });

  test("applyUnderscoreGuard: bỏ dòng lách, giữ nguyên nội dung dòng còn lại, không đụng khung/dòng đã bỏ", () => {
    const entries = [
      { kind: "skeleton", text: "2) Bệnh sử_khung" },
      kept(bullet("Ho 3 ngày")),
      kept(bullet("Amlodipin_5mg")),
      { kind: "dropped", text: bullet("Đau_đầu") },
    ];
    const before = entries.map((entry) => entry.text);
    const seen = [];
    applyUnderscoreGuard(entries, "sec2a", (list, pairFn) => {
      seen.push(typeof pairFn);
      return dropBlockedPairs(list, pairFn);
    });
    assert.deepEqual(kinds(entries), ["skeleton", "kept", "dropped", "dropped"]);
    assert.deepEqual(entries.map((entry) => entry.text), before);
    assert.deepEqual(seen, ["function"]);
  });

  test("applyUnderscoreGuard: cặp lách bị bỏ cả hai, dòng đứng riêng còn lại", () => {
    const entries = [kept(bullet("Ho 3 ngày")), kept(bullet("Amlodipin_buổi_sáng")), kept(bullet("5mg"))];
    applyUnderscoreGuard(entries, "sec2a", dropBlockedPairs);
    assert.deepEqual(kinds(entries), ["kept", "dropped", "dropped"]);
  });
});

describe("T120 — drop-blocked-pairs", () => {
  const blockPair = (x, y) => x === "A" && y === "B";

  test("isRelaxedLine: chỉ dòng được nới nhờ 'tăng <tên bệnh>' mới true", () => {
    assert.equal(isRelaxedLine("Tăng huyết áp đang dùng amlodipin"), true);
    assert.equal(isRelaxedLine(bullet("Tăng huyết áp đang dùng amlodipin")), true);
    assert.equal(isRelaxedLine("Tăng_huyết_áp_đang_dùng_amlodipin"), true);
    assert.equal(isRelaxedLine("Ho 3 ngày"), false);
    assert.equal(isRelaxedLine("Tăng amlodipin"), false);
    assert.equal(isRelaxedLine(null), false);
  });

  test("cặp bị chặn không có dòng nới: bỏ cả hai", () => {
    const entries = [kept("A"), kept("B"), kept("C")];
    dropBlockedPairs(entries, blockPair);
    assert.deepEqual(kinds(entries), ["dropped", "dropped", "kept"]);
  });

  test("cặp bị chặn có dòng nới: chỉ bỏ dòng nới, dòng bên cạnh còn (soát lại hàng mới)", () => {
    const entries = [kept("A", { relaxed: true }), kept("B")];
    dropBlockedPairs(entries, blockPair);
    assert.deepEqual(kinds(entries), ["dropped", "kept"]);
  });

  test("hai dòng cùng nới: bỏ cả hai; cặp mới sau khi bỏ được soát lại", () => {
    const both = [kept("A", { relaxed: true }), kept("B", { relaxed: true })];
    dropBlockedPairs(both, blockPair);
    assert.deepEqual(kinds(both), ["dropped", "dropped"]);
    // Bỏ dòng nới X làm P và Q liền nhau; cặp (P,Q) bị chặn thì cả hai bị bỏ
    const chain = [kept("P"), kept("X", { relaxed: true }), kept("Q")];
    dropBlockedPairs(chain, (x, y) => (x === "P" && y === "X") || (x === "P" && y === "Q"));
    assert.deepEqual(kinds(chain), ["dropped", "dropped", "dropped"]);
  });

  test("khung skeleton không bị bỏ và ngăn hai dòng kept ghép thành cặp", () => {
    const entries = [kept("A"), { kind: "skeleton", text: "B" }, kept("B")];
    dropBlockedPairs(entries, blockPair);
    assert.deepEqual(kinds(entries), ["kept", "skeleton", "kept"]);
    const skeletonOnly = [{ kind: "skeleton", text: "A" }, kept("B")];
    dropBlockedPairs(skeletonOnly, blockPair);
    assert.deepEqual(kinds(skeletonOnly), ["skeleton", "kept"]);
  });

  test("cặp không liền nhau (cách một dòng) không xét; dòng đã dropped bị bỏ qua khi ghép cặp", () => {
    const apart = [kept("A"), kept("C"), kept("B")];
    dropBlockedPairs(apart, blockPair);
    assert.deepEqual(kinds(apart), ["kept", "kept", "kept"]);
    // Dòng giữa đã dropped: A và B trở thành liền nhau trong danh sách còn sống
    const gap = [kept("A"), { kind: "dropped", text: "C" }, kept("B")];
    dropBlockedPairs(gap, blockPair);
    assert.deepEqual(kinds(gap), ["dropped", "dropped", "dropped"]);
  });
});
