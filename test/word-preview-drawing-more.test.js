// Bổ sung ca kiểm thử cho buildDrawing (T87b): giá trị mặc định của vị trí neo, viền, bóng.
// Dữ liệu giả, tự dựng nút XML bằng object giống word-preview-drawing.test.js.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { buildDrawing } from "../lib/word-preview/docx-drawing.js";

// Dựng nút XML tối giản đúng hình dạng { name, attrs, children, text } như parseXml sinh ra
function el(name, attrs = {}, children = [], text = "") {
  const attrStr = Object.entries(attrs).map(([key, value]) => ` ${key}="${value}"`).join("");
  return { name, attrs: attrStr, children, text };
}

function makeCtx(overrides = {}) {
  return {
    inCell: false,
    pageLeft: 90,
    width: 600,
    overflowLeft: 90,
    overflowRight: 75,
    buildBlocks: () => [],
    ...overrides,
  };
}

const emuPx = (px) => String(Math.round(px * 9525));

// Khung chữ inline với spPr tuỳ ý
function textboxWith(spPrChildren) {
  return el("w:drawing", {}, [
    el("wp:inline", {}, [
      el("wp:extent", { cx: emuPx(200), cy: emuPx(100) }),
      el("wps:spPr", {}, spPrChildren),
      el("wps:bodyPr"),
      el("w:txbxContent", {}, [el("w:p")]),
    ]),
  ]);
}

const solid = (hex) => el("a:solidFill", {}, [el("a:srgbClr", { val: hex })]);

describe("buildDrawing — mặc định của ảnh neo", () => {
  test("positionH không có posOffset: lệch ngang coi như 0 (left = 0 - paraLeft)", () => {
    const anchor = (paraLeft) => buildDrawing(el("w:drawing", {}, [
      el("wp:anchor", {}, [
        el("wp:extent", { cx: emuPx(100), cy: emuPx(50) }),
        el("wp:positionH", { relativeFrom: "column" }),
        el("wp:positionV", {}, [el("wp:posOffset", {}, [], emuPx(7))]),
        el("a:blip", { "r:embed": "rA" }),
      ]),
    ]), makeCtx(), paraLeft).anchor;
    assert.deepEqual(anchor(0), { left: 0, top: 7 });
    assert.deepEqual(anchor(30), { left: -30, top: 7 });
  });
});

describe("buildDrawing — viền và bóng của khung chữ", () => {
  test("a:ln không có w: độ dày mặc định 1px (9525 EMU), vẫn giữ màu đã khai", () => {
    const box = buildDrawing(textboxWith([el("a:ln", {}, [solid("1F3A93")])]), makeCtx(), 0);
    assert.equal(box.style.border, "1px solid #1F3A93");
    // Có w thì độ dày đổi theo (loại trừ việc hằng số bị cố định)
    const thick = buildDrawing(textboxWith([el("a:ln", { w: "28575" }, [solid("1F3A93")])]), makeCtx(), 0);
    assert.equal(thick.style.border, "3px solid #1F3A93");
  });

  test("a:ln không có solidFill: màu viền mặc định là đen #000000", () => {
    const box = buildDrawing(textboxWith([el("a:ln", { w: "19050" })]), makeCtx(), 0);
    assert.equal(box.style.border, "2px solid #000000");
  });

  test("a:ln chứa a:noFill: không có border", () => {
    const box = buildDrawing(textboxWith([el("a:ln", { w: "19050" }, [el("a:noFill"), solid("1F3A93")])]), makeCtx(), 0);
    assert.equal("border" in box.style, false);
    assert.equal(box.type, "textbox");
  });

  test("bóng không có a:alpha: hậu tố màu mặc định là ff (không trong suốt)", () => {
    const shadow = el("a:effectLst", {}, [
      el("a:outerShdw", { dist: "38100", dir: "0" }, [el("a:srgbClr", { val: "336699" })]),
    ]);
    const box = buildDrawing(textboxWith([shadow]), makeCtx(), 0);
    assert.equal(box.style.boxShadow, "4px 0px 0 #336699ff");
  });
});
