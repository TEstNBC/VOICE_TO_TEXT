// T163: mọi ô tích trong màn bác sĩ phải đủ lớn để bấm bằng ngón tay (size-5 = 20px), không còn h-4 w-4.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const FILES = ["handwriting-source", "lab-source", "review-panel", "symptom-picker"];

test("T163: ô tích ở 4 khối dùng size-5", () => {
  for (const name of FILES) {
    const src = readFileSync(new URL(`../components/doctor/${name}.js`, import.meta.url), "utf8");
    const box = src.match(/<input[^>]*type="checkbox"[\s\S]*?\/>/)?.[0] ?? "";
    assert.ok(box.includes("size-5"), `${name} thiếu size-5`);
    assert.equal(box.includes("h-4 w-4"), false, `${name} còn ô tích nhỏ`);
  }
});
