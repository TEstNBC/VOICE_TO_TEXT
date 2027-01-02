// T164: mục Viết tay, Xét nghiệm, Số đo thu gọn được trên màn nhỏ; nội dung chỉ ẩn bằng CSS để không mất dữ liệu đang nhập.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../components/${p}`, import.meta.url), "utf8");

test("T164: SourceCard chỉ ẩn nội dung bằng CSS, chỉ hiện nút dưới 1024px", () => {
  const src = read("ui/source-card.js");
  assert.ok(src.includes('"hidden lg:contents"'), "phải ẩn bằng CSS, từ 1024px luôn mở");
  assert.ok(src.includes("aria-expanded={isOpen || forceOpen}"));
  assert.match(src, /lg:hidden/);
  assert.equal(src.includes("isOpen ? children"), false, "không được bỏ hẳn children khỏi cây React");
});

test("T164: đúng 3 khối bật collapsible, ghi chú bác sĩ thì không", () => {
  for (const f of ["doctor/handwriting-source.js", "doctor/lab-source.js", "doctor/measures-panel.js"]) {
    assert.match(read(f), /\bcollapsible\b/, f);
  }
  assert.equal(/\bcollapsible\b/.test(read("doctor/doctor-note-source.js")), false);
});

test("T164: khối tự mở khi có lỗi (Viết tay, Xét nghiệm) và nút Thu gọn bị khóa", () => {
  assert.match(read("ui/source-card.js"), /forceOpen/);
  assert.match(read("ui/source-card.js"), /disabled=\{forceOpen\}/);
  for (const f of ["doctor/handwriting-source.js", "doctor/lab-source.js"]) {
    assert.ok(read(f).includes("forceOpen={Boolean(errorMessage)}"), f);
  }
});
