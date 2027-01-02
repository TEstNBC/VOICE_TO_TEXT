// Test T49: gõ trên tờ Word không làm vỡ nháp, dòng giống tiêu đề vẫn là nội dung. Chỉ dùng dữ liệu giả.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { composeLocalDraft } from "../lib/auto-draft/compose-local-draft.js";
import { extractEditableBlocksFromDraft } from "../lib/merge/viet-y-editor-sync.js";
import { SAMPLE_CASES } from "../lib/sample-cases.js";
import { writeDraftBlock } from "../lib/word-preview/write-draft-block.js";

const CASE = SAMPLE_CASES.find((item) => item.id === "CA-002");
const { speech, handwriting, doctorNote, labs } = CASE.sampleSources;
const FULL = composeLocalDraft({ caseRecord: CASE, speechText: speech, handwritingText: handwriting, doctorNote, labItems: labs }).draft;
const blocksOf = (draft) => extractEditableBlocksFromDraft(draft).blocks;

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
