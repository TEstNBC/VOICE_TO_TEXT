// Test T49: gõ trên tờ Word không làm vỡ nháp, không che số hàng khác, và luôn báo dòng Word in thiếu. Chỉ dùng dữ liệu giả.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { composeLocalDraft } from "../lib/auto-draft/compose-local-draft.js";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../lib/merge/viet-y-editor-sync.js";
import { SAMPLE_CASES } from "../lib/sample-cases.js";
import { MEASURE_CELLS } from "../lib/word-preview/edit-regions.js";
import { readMeasureCell, writeMeasureCell } from "../lib/word-preview/measure-cells.js";
import { listHiddenLines } from "../lib/word-preview/measure-rows.js";
import { writeDraftBlock } from "../lib/word-preview/write-draft-block.js";

const CASE = SAMPLE_CASES.find((item) => item.id === "CA-002");
const { speech, handwriting, doctorNote, labs } = CASE.sampleSources;
const FULL = composeLocalDraft({ caseRecord: CASE, speechText: speech, handwritingText: handwriting, doctorNote, labItems: labs }).draft;
const EMPTY = composeLocalDraft({ caseRecord: CASE }).draft;
const blocksOf = (draft) => extractEditableBlocksFromDraft(draft).blocks;
const cellBy = (rowKey, field) => Object.values(MEASURE_CELLS).find((cell) => cell.rowKey === rowKey && cell.field === field);
const read = (draft, rowKey, field) => readMeasureCell(draft, cellBy(rowKey, field));

// Gõ từng phím vào cuối khung như ô nhập thật: ô giữ chữ vừa gõ chừng nào nháp còn đúng lần ghi trước
function typeInto(draft, key, typed) {
  let text = blocksOf(draft)[key];
  let stored = text;
  let next = draft;
  for (const char of typed) {
    const current = blocksOf(next)[key];
    text = (current === stored ? text : current) + char;
    ({ nextDraft: next, stored } = writeDraftBlock(next, key, text));
  }
  return next;
}

describe("T49 gõ trong khung xanh", () => {
  const headings = ["Phụ lục B đính kèm", "PHỤ LỤC A", "5/ NỘI NĂNG", "6/ ĐỊNH HƯỚNG", "1/ THÔNG TIN", "(c) Bảng Stick", "(d) Nhiệt lưu", "4/ TỔNG HỢP"];
  for (const gap of ["\n", "\n\n", "\n\n\n", "\n \n"]) {
    test(`dòng giống tiêu đề sau ${JSON.stringify(gap)} vẫn là nội dung, mục khác giữ nguyên`, () => {
      for (const key of ["sec1", "sec2a", "sec4b", "sec4c", "sec4f", "sec5", "sec6"]) {
        for (const heading of headings) {
          const next = typeInto(FULL, key, `\nXem thêm${gap}${heading}\nhết`);
          const label = `${key} ${heading}`;
          const { [key]: mine, ...others } = blocksOf(next);
          const { [key]: _old, ...before } = blocksOf(FULL);
          assert.deepEqual(others, before, label);
          assert.equal(mine.split(heading).length, blocksOf(FULL)[key].split(heading).length + 1, `${label}: đúng một bản`);
          assert.ok(mine.endsWith("\nhết"), label);
        }
      }
    });
  }
});

describe("T49 sửa ô số không che số khác", () => {
  const FREE = "Phổi T: 2,2 | P: 5,8; Đại tràng T: 3,2 | P: 6,5";

  test("câu PI bác sĩ gõ dưới dòng \"Chưa ghi nhận\" vẫn giữ số khi điền hàng khác", () => {
    const draft = replaceEditableBlockInDraft(EMPTY, "sec4e", `${blocksOf(EMPTY).sec4e}\n${FREE}`);
    const next = writeMeasureCell(draft, cellBy("daday", "piLeft"), "4,1");
    assert.equal(read(next, "daday", "piLeft"), "4,1");
    for (const row of ["phoi", "daitrang"]) {
      for (const field of ["piLeft", "piRight"]) assert.equal(read(next, row, field), read(draft, row, field), `${row} ${field}`);
    }
    assert.ok(next.includes(FREE));
  });

  test("dòng có số đang bị câu khác che thì không bị ghi đè", () => {
    const draft = replaceEditableBlockInDraft(EMPTY, "sec4d", "chân lạnh\nLòng bàn chân: 36,0 (đo lần 2)");
    let next = draft;
    for (const typed of ["3", "35", "35,", "35,8"]) next = writeMeasureCell(next, cellBy("sole", "temp"), typed);
    assert.equal(read(next, "sole", "temp"), "35,8");
    assert.ok(next.includes("Lòng bàn chân: 36,0 (đo lần 2)") && next.includes("chân lạnh"));
    assert.equal(blocksOf(next).sec4d.split("\n").length, 3);
  });

  test("câu PI không có dấu | : ghi ô khác không đưa số bị cắt vào nháp", () => {
    const draft = replaceEditableBlockInDraft(EMPTY, "sec4e", "Phổi: PI(T): 4,2; PI(P): 5,1");
    const next = writeMeasureCell(draft, cellBy("phoi", "prLeft"), "80");
    assert.deepEqual(["piLeft", "piRight", "prLeft"].map((field) => read(next, "phoi", field)), ["4,2", "5,1", "80"]);
  });

  test("số nguyên đúng ở một cột không bị thay bằng số thập phân của chỗ khác trong câu", () => {
    for (const [line, field, typed, expected] of [
      ["Phổi: PI(T): 4; PI(P): 4,2", "prLeft", "80", { piLeft: "4", piRight: "4,2" }],
      ["Phổi: PI(T): 4,2; PI(P): 4", "prLeft", "80", { piLeft: "4,2", piRight: "4" }],
      ["Phổi: PI(T): 5; PI(P): 5,8; PR(T): 80", "prRight", "82", { piLeft: "5", piRight: "5,8", prLeft: "80" }],
      ["Phổi và Tâm bào: 4 | 4,5", "prLeft", "80", { piLeft: "4", piRight: "4,5" }],
      ["Phổi, Thận: 5 | 5,5 | 80 | 82", "prRight", "84", { piLeft: "5", piRight: "5,5", prLeft: "80" }],
      ["Phổi: PI(T): 4; PI(P): 5 đo lại sau 4,5 giờ", "prLeft", "80", { piLeft: "4", piRight: "5" }],
      ["Phổi: PI(T): 4; PI(P): 5; Đại tràng: PI(T): 4,8; PI(P): 5,5", "prLeft", "80", { piLeft: "4", piRight: "5" }],
      ["Phổi: PI(T): 4; PI(P): 5; đo lại PI(T): 4,6", "prLeft", "80", { piLeft: "4", piRight: "5" }],
      ["Phổi: PI(T): 4,2?; PI(P): 5", "prLeft", "80", { piLeft: "4,2?", piRight: "5" }],
    ]) {
      const next = writeMeasureCell(replaceEditableBlockInDraft(EMPTY, "sec4e", line), cellBy("phoi", field), typed);
      for (const [other, value] of Object.entries({ ...expected, [field]: typed })) assert.equal(read(next, "phoi", other), value, `${line} -> ${other}`);
    }
  });
});

describe("T49 báo dòng Word in thiếu", () => {
  const hidden = (key, line) => listHiddenLines(replaceEditableBlockInDraft(EMPTY, key, line), key);

  test("còn chữ hoặc số không vào bảng thì báo cả dòng", () => {
    for (const [key, line] of [
      ["sec4e", "Thận: đau lưng, chưa đo"],
      ["sec4e", "Phổi: PI(T): 4,2 | PI(P): 5,1 | PR(T): 80 | PR(P): 82 | Sóng: đều | đo lại lần 2"],
      ["sec4e", "Phổi: PI(T): 4,2, PI(P): 5,1, bệnh nhân đau khi đo"],
      ["sec4e", "Phổi: PI(T): 4,2; PI(P): 5,1"],
      ["sec4d", "Đầu | 36,7 | đo lại sau 5 phút"],
      ["sec4d", "Trán sau khi nghỉ: 36,7°C"],
    ]) assert.deepEqual(hidden(key, line), [line]);
  });

  test("dòng đã vào bảng đủ thì không báo", () => {
    for (const draft of [FULL, EMPTY]) for (const key of ["sec4d", "sec4e"]) assert.deepEqual(listHiddenLines(draft, key), []);
    for (const line of ["Phổi: PI(T): 4,2 | PI(P): 5,1 | PR(T): 80 | PR(P): 82 | Sóng: đều", "Phổi (N.cái) | 2,2 | 5,8"]) assert.deepEqual(hidden("sec4e", line), []);
    for (const line of ["Trán: 36,7°C | đo lại", "Đầu (đo tại trán): 36,7°C [Nguồn: viết tay]"]) assert.deepEqual(hidden("sec4d", line), []);
    let draft = EMPTY;
    Object.values(MEASURE_CELLS).forEach((cell, i) => { draft = writeMeasureCell(draft, cell, cell.field === "temp" ? "36,7" : `${i},5`); });
    for (const key of ["sec4d", "sec4e"]) assert.deepEqual(listHiddenLines(draft, key), []);
  });
});
