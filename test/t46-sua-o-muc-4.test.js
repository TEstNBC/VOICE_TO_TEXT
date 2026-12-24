// Test T46: ô 4(a), 4(b), 4(c) phải hiện số đo và sửa được trên tờ mẫu Word. Chỉ dùng dữ liệu giả.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { buildDemoMergedBullets } from "../lib/merge/bullet-sanitizer.js";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../lib/merge/viet-y-editor-sync.js";

const compose = (sources) => composeVietYDraft({ caseRecord: { id: "CA-001" }, ...sources, bulletDraft: buildDemoMergedBullets(sources).draft });
const blocksOf = (draft) => extractEditableBlocksFromDraft(draft).blocks;
const DRAFT = compose({ handwritingText: "Áp huyết 140/90. Glucose 6.5 mmol/L. pH nước tiểu 6.5" });

describe("T46: tách ô tờ mẫu Word", () => {
  test("ô 4a, 4b, 4c chứa cả dòng số đo", () => {
    const blocks = blocksOf(DRAFT);
    assert.match(blocks.sec4a, /140\/90 mmHg[\s\S]*YBS kết luận/);
    assert.match(blocks.sec4b, /pH nước tiểu: 6\.5/);
    assert.match(blocks.sec4c, /Glucose huyết: 6\.5 mmol\/L/);
  });

  test("sửa ô nào thì đọc lại đúng ô đó, ô khác không đổi", () => {
    const before = blocksOf(DRAFT);
    for (const key of Object.keys(before)) {
      const after = blocksOf(replaceEditableBlockInDraft(DRAFT, key, "  Bác sĩ sửa 120/80"));
      assert.deepEqual(after, { ...before, [key]: "  Bác sĩ sửa 120/80" }, key);
    }
  });

  test("dòng nguồn trông giống tiêu đề không làm lệch ô", () => {
    const text = "Đề nghị khám lại\nHuyết áp cao 2 năm\n1/2 viên mỗi sáng\n5/ ngủ kém\n(c) ghi thêm";
    const blocks = blocksOf(compose({ handwritingText: text, doctorNote: "Huyết áp cần theo dõi\nTiền sử dạ dày" }));
    for (const line of text.split("\n")) assert.ok(blocks.sec2a.includes(line), line);
    assert.match(blocks.sec4fg, /Huyết áp cần theo dõi[\s\S]*Tiền sử dạ dày/);
    assert.match(blocks.sec4a, /YBS kết luận/);
  });

  test("nháp kiểu cũ không có chữ (a), (b) vẫn tách theo từ khóa", () => {
    const blocks = blocksOf("4/ TỔNG HỢP\nÁp huyết\n  120/80\nGlucose\n  5,5");
    assert.equal(blocks.sec4a, "  120/80");
    assert.equal(blocks.sec4c, "  5,5");
  });
});
