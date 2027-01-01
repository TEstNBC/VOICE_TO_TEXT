// Kiểm thử T132c: nháp quá dài phải có cảnh báo, gõ thêm dòng không làm dời khung đang sửa, (g) trước (f) giữ đúng thứ tự.
// Chỉ dùng dữ liệu giả mã ca CA-001.

import assert from "node:assert/strict";
import fs from "node:fs";
import { before, describe, test } from "node:test";
import { buildPaperModel, keyedBlocks } from "../components/doctor/word-paper-model.js";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { getBadtTemplateParts } from "../lib/word-preview/template-parts.js";
import { writeDraftBlock } from "../lib/word-preview/write-draft-block.js";

const CA = { id: "CA-001", recordCode: "HS-2026-0101", age: 58, gender: "Nam", visitTime: "08:30" };
const textOf = (block) => (block.inlines ?? []).map((item) => (item.type === "text" ? item.text : "")).join("");
let template;
let base;

const modelOf = (mergedDraft) => buildPaperModel({ template, mergedDraft, currentCase: CA, labItems: [] });
function linesOf(mergedDraft, key) {
  const box = modelOf(mergedDraft).blocks.find((block) => block.type === "draft" && block.key === key);
  return box.blocks.map(textOf).slice(1).filter(Boolean);
}

before(async () => {
  template = await getBadtTemplateParts();
  base = composeVietYDraft({ caseRecord: CA, handwritingText: "HA T: 118/76, P: 120/78. Trán 36,7. Lòng bàn tay 36,2. Lòng bàn chân 35,1." });
});

describe("T132c: nháp quá dài", () => {
  test("nháp bị cắt ở 12.000 ký tự thì model báo isTooLong, nháp thường thì không", () => {
    const many = Array.from({ length: 500 }, (_, i) => `  Ghi chú nhiệt phòng bình thường ${i}`).join("\n");
    assert.equal(modelOf(writeDraftBlock(base, "sec4d", many).nextDraft).isTooLong, true);
    assert.equal(modelOf(base).isTooLong, false);
    assert.equal(modelOf("").isTooLong, false);
  });

  test("bị cắt ở bước đầu rồi co lại dưới 12.000 vì bỏ dấu cách thừa: vẫn phải báo", () => {
    const many = Array.from({ length: 200 }, (_, i) => `  Ghi chú ${i}${" ".repeat(80)}`).join("\n");
    const draft = writeDraftBlock(base, "sec4d", many).nextDraft;
    assert.equal(JSON.stringify(modelOf(draft).blocks).includes("Ghi chú 199"), false, "ca thử phải bị cắt thật");
    assert.equal(modelOf(draft).isTooLong, true);
  });

  test("tờ giấy có câu cảnh báo khi isTooLong", () => {
    const source = fs.readFileSync("components/doctor/word-paper.js", "utf8");
    assert.match(source, /isTooLong/);
    assert.match(source, /12\.000 ký tự/);
  });
});

describe("T132c: thêm dòng không dời các khối khác", () => {
  for (const key of ["sec2a", "sec4a", "sec4e", "sec4f", "sec6"]) {
    test(`${key}: thêm dòng thì khóa của mọi khối cũ giữ nguyên và đúng thứ tự cũ`, () => {
      const first = writeDraftBlock(base, key, "  Dòng một").nextDraft;
      const more = writeDraftBlock(base, key, "  Dòng một\n  ghi chú thêm\n  ghi chú nữa").nextDraft;
      const a = keyedBlocks(modelOf(first).blocks);
      const b = keyedBlocks(modelOf(more).blocks);
      assert.equal(new Set(b.map((item) => item.key)).size, b.length, "khóa bị trùng");
      const keysB = b.map((item) => item.key);
      assert.deepEqual(keysB.filter((k) => a.some((item) => item.key === k)), a.map((item) => item.key));
      // Khối nằm sau khung đang sửa không được đổi khóa
      const textAt = new Map(b.map((item) => [item.key, item.block.type === "p" ? textOf(item.block) : item.block.key]));
      const from = a.findIndex((item) => item.block.key === key);
      for (const item of a.slice(from + 1)) {
        if (item.block.paraId || item.block.type !== "p") assert.ok(textAt.has(item.key), item.key);
      }
    });
  }
});

describe("T132c: (g) đứng trước (f), có dòng trùng nhau", () => {
  test("giữ đúng thứ tự dòng trong từng khung", () => {
    const draft = ["4/ TỔNG HỢP HIỆN TRẠNG SỨC KHỎE", "(g) Tiền sử, ưu tiên cắt nguy cơ", "  Dòng trùng", "  Dị ứng tôm", "(f) Tiêm chủng / F0", "  Đã tiêm 3 mũi", "  Dòng trùng"].join("\n");
    assert.deepEqual(linesOf(draft, "sec4f"), ["Đã tiêm 3 mũi", "Dòng trùng"]);
    assert.deepEqual(linesOf(draft, "sec4fg"), ["Dòng trùng", "Dị ứng tôm"]);
  });
});
