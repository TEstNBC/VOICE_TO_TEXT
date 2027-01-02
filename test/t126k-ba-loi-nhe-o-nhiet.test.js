// Kiểm thử T126k: gõ lại cả cụm không lặp ghi chú, mẩu số cũ không thành ghi chú, mở ô chưa gõ thì không báo đỏ.
// Chỉ dùng dữ liệu giả mã ca CA-001.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { isTypedKept, startCellTyping, typeCell } from "../lib/word-preview/cell-typing.js";
import { readMeasureCell, writeMeasureCell } from "../lib/word-preview/measure-cells.js";
import { writeDraftBlock } from "../lib/word-preview/write-draft-block.js";

const HEAD = { blockKey: "sec4d", rowKey: "head", field: "temp" };
const BASE = composeVietYDraft({ caseRecord: { id: "CA-001" } });
const typed = (value) => writeDraftBlock(BASE, "sec4d", `  Trán: ${value}`).nextDraft;
const row = (draft) => draft.split("\n").filter((line) => line.trim().startsWith("Trán")).join(" // ").trim();
const count = (text, part) => text.split(part).length - 1;

describe("T126k: gõ lại cả cụm", () => {
  for (const [old, text, note] of [["nóng, ẩm", "nóng, ẩm", "ẩm"], ["36,7 đo lại", "36,7 đo lại", "đo lại"], ["36,7; đau đầu", "36,8; đau đầu", "đau đầu"], ["36,7; Đau đầu", "36,8; đau đầu", "đau đầu"]]) {
    test(`${old} -> ${text}, mở lại ba lần`, () => {
      let draft = typed(old);
      for (let i = 0; i < 3; i += 1) draft = typeCell(startCellTyping(draft), draft, HEAD, text).nextDraft;
      assert.equal(count(row(draft).toLowerCase(), note), 1, row(draft));
    });
  }
  test("ghi chú khác chữ vẫn giữ cả hai", () => {
    const text = row(writeMeasureCell(typed("36,7; đau đầu"), HEAD, "36,8; tay run"));
    assert.ok(text.includes("đau đầu") && text.includes("tay run"), text);
  });
});

describe("T126k: mẩu của số cũ không thành ghi chú", () => {
  // [giá trị cũ, ô hiện, chữ còn lại sau khi gõ 38,5]
  for (const [old, shown, kept] of [
    ["36,7 độ", "36,7", ""], ["36,7 độ C", "36,7", ""], ["36,7 độ C; đau đầu", "36,7", "đau đầu"], ["36,7 độ (nóng)", "36,7", "(nóng)"],
    ["36,7 độ ẩm cao", "36,7", "độ ẩm cao"], ["36,7 - 36,9", "36,7 - 36,9", ""], ["36,7 – 36,9; đau đầu", "36,7 – 36,9", "đau đầu"],
    ["36, 7", "36, 7", ""], ["36, 7; đau đầu", "36, 7", "đau đầu"], ["36,7 - 8h sáng", "36,7", "- 8h sáng"], ["36,7 - 2 lần đo", "36,7", "- 2 lần đo"],
    ["36, 7 ngày", "36", "7 ngày"], ["36, 7°C", "36, 7", ""], ["36,7 - 36,9 lúc 9h", "36,7 - 36,9", "lúc 9h"], ["36,7; 36,8", "36,7", "36,8"], ["36,7, đo lại 36,8", "36,7", "đo lại 36,8"],
  ]) {
    test(old, () => {
      const draft = typed(old);
      assert.equal(readMeasureCell(draft, HEAD), shown);
      assert.equal(row(writeMeasureCell(draft, HEAD, "38,5")), `Trán: 38,5°C | ngoài chuẩn (> max)${kept && ` ${kept}`}`);
    });
  }
});

describe("T126k: mở ô chưa gõ thì không báo đỏ", () => {
  for (const old of ["9h: 36,7", "nóng [xem lại]", "36,7 độ", "36,7 - 36,9", "36, 7"]) {
    test(old, () => {
      const stored = readMeasureCell(typed(old), HEAD);
      assert.equal(isTypedKept(HEAD, stored, stored), true);
    });
  }
  test("gõ thêm dấu : vẫn báo đỏ", () => assert.equal(isTypedKept(HEAD, "nóng: ẩm", "nóng ẩm"), false));
});
