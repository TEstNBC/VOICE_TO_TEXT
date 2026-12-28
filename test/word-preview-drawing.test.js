// Kiểm thử trực tiếp buildDrawing (dữ liệu giả, tự dựng nút XML bằng object).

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

describe("buildDrawing — ảnh nhúng và ảnh neo", () => {
  test("hình nhúng (wp:inline) đổi EMU sang px, co lại khi vượt rộng trang và cắt mép a:srcRect", () => {
    const drawing = el("w:drawing", {}, [
      el("wp:inline", {}, [
        el("wp:extent", { cx: emuPx(120), cy: emuPx(60) }),
        el("a:blip", { "r:embed": "rId10" }),
        el("a:srcRect", { t: "10000", r: "20000", b: "0", l: "5000" }),
      ]),
    ]);
    const img = buildDrawing(drawing, makeCtx(), 20);
    assert.deepEqual(img, {
      type: "image",
      relId: "rId10",
      width: 120,
      height: 60,
      anchor: null,
      style: { objectViewBox: "inset(10% 20% 0% 5%)" },
    });

    // Ảnh inline rộng hơn ctx.width (600px) bị thu tỷ lệ về đúng 600px
    const wide = el("w:drawing", {}, [
      el("wp:inline", {}, [
        el("wp:extent", { cx: emuPx(1200), cy: emuPx(400) }),
        el("a:blip", { "r:embed": "rId11" }),
      ]),
    ]);
    const scaled = buildDrawing(wide, makeCtx(), 0);
    assert.equal(scaled.width, 600);
    assert.equal(scaled.height, 200);
    assert.deepEqual(scaled.style, {});
  });

  test("ảnh neo (wp:anchor) tính vị trí theo paraLeft, relativeFrom=page và inCell", () => {
    const makeAnchor = (posHAttrs, posHChildren, posVOffset = 15) => el("w:drawing", {}, [
      el("wp:anchor", {}, [
        el("wp:extent", { cx: emuPx(100), cy: emuPx(50) }),
        el("wp:positionH", posHAttrs, posHChildren),
        el("wp:positionV", {}, [el("wp:posOffset", {}, [], emuPx(posVOffset))]),
        el("a:blip", { "r:embed": "rId20" }),
      ]),
    ]);

    // Vị trí tính từ vùng chữ: left = 80 - paraLeft (30) = 50
    const relCol = buildDrawing(makeAnchor({ relativeFrom: "column" }, [el("wp:posOffset", {}, [], emuPx(80))]), makeCtx(), 30);
    assert.deepEqual(relCol.anchor, { left: 50, top: 15 });

    // relativeFrom="page" ngoài ô bảng: trừ pageLeft (90) -> 200 - 90 = 110, rồi trừ paraLeft (30) = 80
    const fromPage = buildDrawing(makeAnchor({ relativeFrom: "page" }, [el("wp:posOffset", {}, [], emuPx(200))]), makeCtx(), 30);
    assert.deepEqual(fromPage.anchor, { left: 80, top: 15 });

    // Trong ô bảng (inCell=true): không trừ pageLeft -> 200 - 30 = 170
    const inCell = buildDrawing(makeAnchor({ relativeFrom: "page" }, [el("wp:posOffset", {}, [], emuPx(200))]), makeCtx({ inCell: true }), 30);
    assert.deepEqual(inCell.anchor, { left: 170, top: 15 });
  });

  test("ảnh neo căn center/right và chặn không vượt mép giấy", () => {
    const anchorWith = (posHChildren, widthPx = 100) => el("w:drawing", {}, [
      el("wp:anchor", {}, [
        el("wp:extent", { cx: emuPx(widthPx), cy: emuPx(40) }),
        el("wp:positionH", {}, posHChildren),
        el("wp:positionV", {}, [el("wp:posOffset", {}, [], "0")]),
        el("a:blip", { "r:embed": "rId21" }),
      ]),
    ]);

    // center: (600 - 100) / 2 = 250; trừ paraLeft (20) = 230
    assert.equal(buildDrawing(anchorWith([el("wp:align", {}, [], "center")]), makeCtx(), 20).anchor.left, 230);
    // right: 600 - 100 = 500; trừ paraLeft (20) = 480
    assert.equal(buildDrawing(anchorWith([el("wp:align", {}, [], "right")]), makeCtx(), 20).anchor.left, 480);
    // Lệch quá mép trái bị chặn ở -overflowLeft (-90); trừ paraLeft (10) = -100
    assert.equal(buildDrawing(anchorWith([el("wp:posOffset", {}, [], emuPx(-500))]), makeCtx(), 10).anchor.left, -100);
    // Lệch quá mép phải bị chặn ở width + overflowRight - w = 600 + 75 - 100 = 575; trừ paraLeft (10) = 565
    assert.equal(buildDrawing(anchorWith([el("wp:posOffset", {}, [], emuPx(2000))]), makeCtx(), 10).anchor.left, 565);
    // Ảnh neo rộng vượt tổng tờ giấy (600 + 90 + 75 = 765) mới bị thu lại
    assert.equal(buildDrawing(anchorWith([el("wp:posOffset", {}, [], "0")], 700), makeCtx(), 0).width, 700);
    assert.equal(buildDrawing(anchorWith([el("wp:posOffset", {}, [], "0")], 1530), makeCtx(), 0).width, 765);
  });

  test("hình thiếu kích thước, thiếu ảnh nguồn hoặc thiếu nút con không ném lỗi", () => {
    const ctx = makeCtx();
    assert.equal(buildDrawing(el("w:drawing"), ctx, 0), null);
    assert.equal(buildDrawing(el("w:drawing", {}, [el("wp:inline", {}, [el("a:blip", { "r:embed": "r1" })])]), ctx, 0), null);
    assert.equal(buildDrawing(el("w:drawing", {}, [el("wp:inline", {}, [el("wp:extent", { cx: emuPx(50), cy: emuPx(50) })])]), ctx, 0), null);
    assert.equal(buildDrawing(el("w:drawing", {}, [el("wp:inline", {}, [el("wp:extent", { cx: emuPx(50), cy: emuPx(50) }), el("a:blip")])]), ctx, 0), null);

    // Lưu ý: khi wp:extent tồn tại nhưng thiếu cx/cy, hàm không trả null mà đổi thành width=0, height=0
    const zeroSize = buildDrawing(el("w:drawing", {}, [
      el("wp:inline", {}, [el("wp:extent"), el("a:blip", { "r:embed": "rZero" })]),
    ]), ctx, 0);
    assert.equal(zeroSize.width, 0);
    assert.equal(zeroSize.height, 0);
  });

  test("hiện chưa đọc docPr (khóa hành vi, lớp render mới chịu trách nhiệm chống chèn thẻ)", () => {
    const drawing = el("w:drawing", {}, [
      el("wp:inline", {}, [
        el("wp:extent", { cx: emuPx(80), cy: emuPx(40) }),
        el("wp:docPr", { id: "1", name: "<script>alert(1)</script>", descr: "<img src=x onerror=alert(1)>" }),
        el("a:blip", { "r:embed": "rIdAlt" }),
      ]),
    ]);
    const res = buildDrawing(drawing, makeCtx(), 0);
    // Lưu ý: buildDrawing hiện bỏ qua hoàn toàn wp:docPr (không sinh trường alt), nên thẻ HTML trong descr/name không lọt ra ngoài
    assert.equal(res.type, "image");
    assert.equal("alt" in res, false);
    assert.doesNotMatch(JSON.stringify(res), /<script|<img|onerror/i);
  });
});

describe("buildDrawing — khung chữ (textbox)", () => {
  test("dựng nền, viền, bóng, padding mặc định và truyền ngữ cảnh con cho buildBlocks", () => {
    let receivedInner = null;
    const content = el("w:txbxContent", {}, [el("w:p")]);
    const spPr = el("wps:spPr", {}, [
      el("a:solidFill", {}, [el("a:srgbClr", { val: "EEF3FB" })]),
      el("a:ln", { w: "19050" }, [el("a:solidFill", {}, [el("a:srgbClr", { val: "1F3A93" })])]),
      el("a:effectLst", {}, [
        el("a:outerShdw", { dist: "38100", dir: "0" }, [
          el("a:srgbClr", { val: "000000" }, [el("a:alpha", { val: "50000" })]),
        ]),
      ]),
    ]);
    const drawing = el("w:drawing", {}, [
      el("wp:inline", {}, [
        el("wp:extent", { cx: emuPx(200), cy: emuPx(100) }),
        spPr,
        el("wps:bodyPr"),
        content,
      ]),
    ]);
    const ctx = makeCtx({
      buildBlocks: (node, inner) => {
        receivedInner = { node, inner };
        return [{ type: "p" }];
      },
    });
    const box = buildDrawing(drawing, ctx, 0);

    assert.equal(box.type, "textbox");
    assert.equal(box.style.backgroundColor, "#EEF3FB");
    assert.equal(box.style.border, "2px solid #1F3A93");
    assert.equal(box.style.boxShadow, "4px 0px 0 #00000080");
    assert.equal(box.style.padding, "4.8px 9.6px 4.8px 9.6px");
    assert.deepEqual(box.blocks, [{ type: "p" }]);
    assert.equal(receivedInner.node, content);
    assert.equal(receivedInner.inner.inCell, true);
    assert.equal(receivedInner.inner.overflowLeft, 0);
    assert.equal(receivedInner.inner.overflowRight, 0);
    assert.equal(receivedInner.inner.width, 180.8);
  });
});
