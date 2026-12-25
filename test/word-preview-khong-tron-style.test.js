// T62: style của tờ Word không trộn thuộc tính gộp (margin) với thuộc tính riêng (marginLeft), tránh cảnh báo của React.

import { test } from "node:test";
import assert from "node:assert/strict";
import { paraCss } from "../lib/word-preview/docx-para-style.js";

const LIMITS = { left: -100, right: -100 };

test("T62 đoạn có và không thụt lề đều ghi đủ bốn lề riêng, không có margin gộp", () => {
  const indented = paraCss({ left: 720 }, LIMITS);
  const plain = paraCss({}, LIMITS);
  assert.equal(indented.marginLeft, "48px");
  assert.equal(plain.marginLeft, 0);
  for (const css of [indented, plain]) {
    assert.equal("margin" in css, false);
    for (const key of ["marginTop", "marginRight", "marginBottom", "marginLeft"]) assert.ok(key in css, key);
  }
});
