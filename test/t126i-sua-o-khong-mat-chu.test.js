// Kiểm thử T126i: gõ hoặc xoá một ô nhiệt không làm mất ý khác trên cùng dòng. Gõ từng phím: xem t126j.
// Chỉ dùng dữ liệu giả mã ca CA-001.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";
import { readMeasureCell, writeMeasureCell } from "../lib/word-preview/measure-cells.js";
import { writeDraftBlock } from "../lib/word-preview/write-draft-block.js";

const KEYS = ["head", "palm", "sole"];
const cell = (rowKey) => ({ blockKey: "sec4d", rowKey, field: "temp" });
const BASE = composeVietYDraft({ caseRecord: { id: "CA-001" } });
const typed = (line) => writeDraftBlock(BASE, "sec4d", `  ${line}`).nextDraft;
const sec4d = (draft) => draft.slice(draft.indexOf("\n(d)"), draft.indexOf("\n(e)"));
const wordTemp = (draft, key) => parseDraftForVietYTemplate(draft.split("\n")).tempRows.find((row) => row.key === key);
const count = (text, part) => text.split(part).length - 1;

describe("T126i: sửa một ô, ý khác trên dòng vẫn còn", () => {
  // [dòng bác sĩ gõ, ô sửa, chữ phải còn]
  const cases = [
    ["Trán: 36,7; bàn tay trái: 36,0", "head", "bàn tay trái: 36,0"],
    ["Trán: 36,7, bàn tay trái: 36,0", "head", "bàn tay trái: 36,0"],
    ["Trán: 36,7; tay lạnh hơn chân", "head", "tay lạnh hơn chân"],
    ["Trán: 36,7, tay lạnh hơn chân", "head", "tay lạnh hơn chân"],
    ["Trán: không đo, chân 35,9", "head", "chân 35,9"],
    ["Trán: không đo; chân 35,9", "head", "chân 35,9"],
    ["Lòng bàn tay: không đo, chân 35,9", "palm", "chân 35,9"],
    ["Trán: nóng, chân lạnh", "head", "chân lạnh"],
    ["Trán: 36,7; đau đầu", "head", "đau đầu"],
    ["Trán: 36,7, đo lại 36,8", "head", "đo lại 36,8"],
    ["Trán: 36,7; đau đầu | đo 8h", "head", "đau đầu"],
    ["Trán: 36,7 (nóng, ẩm)", "head", "(nóng, ẩm)"],
    ["Trán: 36,7°C (nóng, ẩm); đau đầu", "head", "(nóng, ẩm); đau đầu"],
    ["Trán: 36,7 lúc 9h", "head", "lúc 9h"],
    ["Trán: [36,7?] lúc 9h", "head", "lúc 9h"],
  ];
  for (const [line, key, kept] of cases) {
    for (const value of ["38,5", ""]) {
      test(`${line}: ${value ? `gõ ${value}` : "xoá ô"}`, () => {
        const draft = typed(line);
        const next = writeMeasureCell(draft, cell(key), value);
        assert.equal(readMeasureCell(next, cell(key)), value, sec4d(next));
        assert.equal(count(sec4d(next), kept), 1, sec4d(next));
        if (line.includes("đo 8h")) assert.equal(count(sec4d(next), "đo 8h"), 1);
        for (const other of KEYS.filter((k) => k !== key)) assert.equal(readMeasureCell(next, cell(other)), readMeasureCell(draft, cell(other)));
        if (value) assert.match(wordTemp(next, key).tempRaw, /^38,5/);
        else assert.equal(wordTemp(next, key).isEmpty, true);
      });
    }
  }

  test("ô mở đầu bằng chữ, dấu tách trong ngoặc tròn không tính", () => {
    const next = writeMeasureCell(typed("Trán: nóng (đỏ, ẩm)"), cell("head"), "38,5");
    assert.doesNotMatch(sec4d(next), /ẩm\)/);
  });

  test("nhãn nguồn không bị in hai lần", () => {
    const next = writeMeasureCell(typed("Trán: 36,7 [Nguồn: ghi âm]; đau đầu"), cell("head"), "38,5");
    assert.equal(count(sec4d(next), "[Nguồn: ghi âm]"), 1, sec4d(next));
    assert.equal(count(sec4d(next), "đau đầu"), 1);
  });
});

describe("T126i: tay trái viết tắt không vào ô lòng bàn tay", () => {
  for (const line of ["Lòng bàn tay T: 36,0", "Lòng bàn tay (T): 36,0", "Bàn tay (trái): 36,0", "Tay T: 36,0"]) {
    test(line, () => {
      const draft = typed(line);
      assert.equal(readMeasureCell(draft, cell("palm")), "");
      assert.equal(wordTemp(draft, "palm").isEmpty, true);
      const next = writeMeasureCell(draft, cell("palm"), "38,5");
      assert.equal(readMeasureCell(next, cell("palm")), "38,5");
      assert.match(wordTemp(next, "palm").tempRaw, /^38,5/);
      assert.ok(sec4d(next).includes(line));
    });
  }
  for (const line of ["Lòng bàn tay P: 36,2", "Bàn tay (phải): 36,2", "Tay: 36,2"]) {
    test(`vẫn nhận: ${line}`, () => assert.equal(readMeasureCell(typed(line), cell("palm")), "36,2"));
  }
});
