// Kiểm thử T126j: mỗi phím ghi từ nháp lúc mở ô, ô chỉ hiện ý đầu, ghi chú nằm ngoài ô luôn được giữ.
// Chỉ dùng dữ liệu giả mã ca CA-001.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";
import { isTypedKept, startCellTyping, typeCell } from "../lib/word-preview/cell-typing.js";
import { readMeasureCell, writeMeasureCell } from "../lib/word-preview/measure-cells.js";
import { writeDraftBlock } from "../lib/word-preview/write-draft-block.js";

const KEYS = ["head", "palm", "sole"];
const LABEL = { head: "Trán", palm: "Lòng bàn tay", sole: "Lòng bàn chân" };
const cell = (rowKey) => ({ blockKey: "sec4d", rowKey, field: "temp" });
const BASE = composeVietYDraft({ caseRecord: { id: "CA-001" } });
const typed = (text) => writeDraftBlock(BASE, "sec4d", text).nextDraft;
const sec4d = (draft) => draft.slice(draft.indexOf("\n(d)"), draft.indexOf("\n(e)"));
const count = (text, part) => text.split(part).length - 1;
const wordTemp = (draft, key) => parseDraftForVietYTemplate(draft.split("\n")).tempRows.find((row) => row.key === key);

// Gõ lần lượt từng bước như màn hình; trả về nháp sau mỗi bước
function play(draft, key, steps) {
  let session = startCellTyping(draft);
  return steps.map((text) => {
    const out = typeCell(session, session.last, cell(key), text);
    session = out.session;
    assert.equal(session.last, out.nextDraft);
    return out.nextDraft;
  });
}
const keysOf = (text) => Array.from({ length: text.length }, (_, i) => text.slice(0, i + 1));
const last = (list) => list[list.length - 1];

const WORDS = ["36,7 tay run", "36,7 chân lạnh", "tay ấm", "bàn tay ấm", "chân lạnh", "trán nóng", "nóng, ẩm", "nóng; ẩm, đỏ", "36,7 đo lại", "36,7 (nóng, ẩm)", "36,7; 36,8", "[36,7?]", "36,7 trong chuẩn"];
const STARTS = { trống: () => BASE, "có ghi chú": (key) => typed(`  ${LABEL[key]}: 36,1; đau đầu | đo 8h`) };

describe("T126j: gõ và xoá lùi từng phím", () => {
  for (const key of KEYS) {
    for (const [name, start] of Object.entries(STARTS)) {
      for (const word of WORDS) {
        test(`${LABEL[key]}, nháp ${name}, gõ "${word}"`, () => {
          const draft = start(key);
          const forward = play(draft, key, keysOf(word));
          const text = sec4d(last(forward));
          const rows = text.split("\n").filter((line) => line.trim().startsWith(LABEL[key]));
          assert.equal(rows.length, 1, text);
          assert.ok(rows[0].includes(word.replace(/[[\]]/g, "").split(" trong")[0]), text);
          assert.doesNotMatch(rows[0], /\|\s*(?:\||$)/);
          for (const note of ["đau đầu", "đo 8h"]) assert.equal(count(text, note), count(sec4d(draft), note), text);
          for (const other of KEYS.filter((k) => k !== key)) assert.deepEqual(wordTemp(last(forward), other), wordTemp(draft, other), text);

          // Xoá lùi hết rồi gõ số: không còn dấu vết của chữ đã gõ, giống gõ thẳng số đó từ đầu
          const back = play(draft, key, [...keysOf(word), ...keysOf(word).reverse(), "", "36,2"]);
          assert.equal(last(back), writeMeasureCell(draft, cell(key), "36,2"));
        });
      }
    }
  }

  test("gõ về đúng số cũ thì nháp về nguyên văn lúc mở ô", () => {
    const draft = typed("  Trán: 36,7; đau đầu");
    assert.equal(last(play(draft, "head", ["36,", "3", "", "36,7"])), draft);
  });

  test("mở lại ô đã gõ chữ nhắc vùng khác: sửa tại chỗ, không thêm dòng", () => {
    for (const line of ["Trán: 36,7 tay run", "Trán: 36,7 chân lạnh", "Trán: 36,7 (chân lạnh)", "Trán: 36,7 (tay run 2 bên)"]) {
      const text = sec4d(last(play(typed(`  ${line}`), "head", ["3", "36", "36,8"])));
      assert.equal(count(text, "Trán"), 1, text);
      assert.ok(text.includes("36,8") && !text.includes("36,7") && text.includes(line.slice(11).replace(/[()]/g, "")), text);
    }
  });
});

describe("T126j: ô chỉ hiện ý đầu", () => {
  for (const [line, shown] of [
    ["Trán: 36,7; đau đầu", "36,7"], ["Trán: 36,7 đo 8h", "36,7"], ["Trán: 36,7°C (nóng, ẩm)", "36,7"], ["Trán: [36,7?] lúc 9h", "[36,7?]"],
    ["Trán: nóng, ẩm", "nóng"], ["Trán: nóng (đỏ, ẩm)", "nóng (đỏ, ẩm)"], ["Trán: 36,7 (chân lạnh)", "36,7"], ["Trán: không đo; chân 35,9", "không đo"],
  ]) {
    test(line, () => assert.equal(readMeasureCell(typed(`  ${line}`), cell("head")), shown));
  }

  test("ý sau là cờ cũ thì không in hai cờ trái nhau", () => {
    const text = sec4d(writeMeasureCell(typed("  Trán: 36,7 trong chuẩn"), cell("head"), "38,5"));
    assert.match(text, /38,5°C \| ngoài chuẩn \(> max\)/);
    assert.doesNotMatch(text, /trong chuẩn/);
  });
});

describe("T126j: nháp bị nguồn khác đổi trong lúc ô đang mở", () => {
  const start = typed("  Trán: 36,7; đau đầu");

  test("đổi mục khác: giữ chữ mới của mục đó, ô vẫn ghi từ bản gốc", () => {
    const first = typeCell(startCellTyping(start), start, cell("head"), "36,8 tay r");
    const merged = writeDraftBlock(first.nextDraft, "sec4c", "  Glucose huyết: 6,4 mmol/l").nextDraft;
    const second = typeCell(first.session, merged, cell("head"), "36,8 tay run");
    assert.ok(second.nextDraft.includes("6,4 mmol/l"));
    assert.equal(count(sec4d(second.nextDraft), "Trán"), 1);
    assert.equal(count(sec4d(second.nextDraft), "đau đầu"), 1);
    assert.doesNotMatch(sec4d(second.nextDraft), /tay r(?!un)/);
  });

  test("đổi chính mục 4(d): không đè mất chữ mới", () => {
    const first = typeCell(startCellTyping(start), start, cell("head"), "36,8");
    const merged = writeDraftBlock(first.nextDraft, "sec4d", "  Trán: 36,8; đau đầu\n  Lòng bàn tay: 36,2").nextDraft;
    const second = typeCell(first.session, merged, cell("head"), "36,9");
    assert.equal(readMeasureCell(second.nextDraft, cell("palm")), "36,2");
    assert.equal(readMeasureCell(second.nextDraft, cell("head")), "36,9");
    assert.ok(second.nextDraft.includes("đau đầu"));
  });
});

describe("T126j: báo đỏ khi nháp không giữ đủ chữ vừa gõ", () => {
  const kept = (text, c = cell("head")) => isTypedKept(c, text, readMeasureCell(writeMeasureCell(BASE, c, text), c));
  for (const text of ["36,7", "36.7", "36,7°C", "36,7 đo lại", "nóng, ẩm", "36,7 (nóng, ẩm)", "[36,7?]", "", "36,7 "]) test(`giữ đủ: "${text}"`, () => assert.equal(kept(text), true));
  for (const text of ["36,7 | 36,8", "nóng: ẩm", "—", `36,7 ${"a".repeat(80)}`]) test(`không giữ đủ: "${text.slice(0, 12)}"`, () => assert.equal(kept(text), false));
  const pi = { blockKey: "sec4e", rowKey: "phoi", field: "piLeft" };
  test("ô PI: giữ như cũ", () => {
    assert.equal(kept("4,2", pi), true);
    assert.equal(isTypedKept(pi, "4,2", "4"), false);
  });
});
