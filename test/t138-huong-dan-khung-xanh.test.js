// Kiểm thử T138: chưa có nháp thì không bảo "Bấm khung xanh", có nút điền mẫu ngay tại tờ Word.

import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, test } from "node:test";
import { getPaperHint } from "../lib/word-preview/paper-hint.js";

const read = (name) => fs.readFileSync(`components/doctor/${name}.js`, "utf8");

describe("T138: hướng dẫn khung xanh", () => {
  test("chỉ bảo bấm khung xanh khi có khung để bấm", () => {
    assert.equal(getPaperHint({ hasBlocks: true, hasDraft: true }).toolbarText, "Bấm khung xanh để sửa");
    assert.equal(getPaperHint({}).toolbarText, "");
    assert.equal(getPaperHint().toolbarText, "");
    for (const hasBlocks of [true, false]) assert.equal(getPaperHint({ readOnly: true, hasBlocks }).toolbarText, "Chỉ xem, đang khóa sửa");
  });

  test("thông báo chưa có nháp hiện khi không có khung, kể cả nháp mất cấu trúc", () => {
    assert.equal(getPaperHint({ canFillSample: true }).showEmptyNote, true);
    assert.equal(getPaperHint({ hasDraft: true }).showEmptyNote, true);
    assert.equal(getPaperHint({ hasBlocks: true, hasDraft: true }).showEmptyNote, false);
  });

  test("nút điền mẫu chỉ hiện khi ca thật sự trống và sửa được", () => {
    for (const readOnly of [true, false]) for (const hasBlocks of [true, false]) for (const hasDraft of [true, false]) for (const canFillSample of [true, false]) {
      const expected = !readOnly && !hasBlocks && !hasDraft && canFillSample;
      assert.equal(getPaperHint({ readOnly, hasBlocks, hasDraft, canFillSample }).showFillButton, expected);
    }
  });

  test("nối dây: nút cao 44px, không đè lời đã ghi, không bấm được lúc nguồn đang bận", () => {
    const paper = read("word-paper");
    assert.match(paper, /id="word-paper-fill-sample"/);
    assert.match(paper.slice(paper.indexOf("word-paper-fill-sample") - 300, paper.indexOf("word-paper-fill-sample") + 500), /min-h-11/);
    assert.match(read("merge-panel"), /onFillSample=\{isSourceBusy \? undefined : onFillSample\}/);
    assert.match(read("doctor-workspace"), /speechText\??\.trim\(\) \? undefined : \(\) => handleFillSample\("speech"\)/);
    assert.doesNotMatch(read("word-paper-toolbar"), /Bấm khung xanh/);
  });
});
