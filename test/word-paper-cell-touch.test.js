// Kiểm thử tĩnh T61: mở rộng vùng chạm ngang cho ô số đo trên tờ Word khi dùng màn cảm ứng.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const source = fs.readFileSync(path.resolve("components/doctor/word-paper-cell.js"), "utf8");

describe("T61 - vùng chạm ngang cho ô số đo trên tờ Word", () => {
  test("có biến --cell-touch-x và vùng chạm ngang chỉ bật với pointer:coarse", () => {
    assert.match(source, /"--cell-touch-x"\s*:/);
    assert.match(source, /\[@media\(pointer:coarse\)\]:inset-x-\[[^\]]*var\(--cell-touch-x\)[^\]]*\]/);
    assert.match(source, /\[@media\(pointer:coarse\)\]:absolute/);
  });

  test("giữ nguyên thuộc tính nút mở ô và không dùng min-w- làm giãn cột", () => {
    const buttonBlock = source.match(/<div\s+id=\{openButtonId\}[\s\S]*?\r?\n\s*>/)?.[0] ?? "";
    assert.ok(buttonBlock, "Không tìm thấy div role=\"button\" của ô số đo");
    assert.match(buttonBlock, /\bid=\{openButtonId\}/);
    assert.match(buttonBlock, /\brole="button"/);
    assert.match(buttonBlock, /\btabIndex=\{0\}/);
    assert.match(buttonBlock, /\baria-label=/);
    assert.match(buttonBlock, /\bclassName="[^"]*\brelative\b/);
    assert.doesNotMatch(buttonBlock, /\bmin-w-/);
  });

  test("file dưới 200 dòng", () => {
    assert.ok(source.split(/\r?\n/).length < 200);
  });
});
