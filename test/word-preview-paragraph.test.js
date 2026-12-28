// Kiểm thử trực tiếp buildParagraph và safeHref (dữ liệu giả, tự dựng nút XML bằng object).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { buildParagraph, safeHref } from "../lib/word-preview/docx-paragraph.js";

// Dựng nút XML tối giản đúng hình dạng { name, attrs, children, text } như parseXml sinh ra
function el(name, attrs = {}, children = [], text = "") {
  const attrStr = Object.entries(attrs).map(([key, value]) => ` ${key}="${value}"`).join("");
  return { name, attrs: attrStr, children, text };
}

const textRun = (text, rPrChildren = []) => el("w:r", {}, [
  ...(rPrChildren.length ? [el("w:rPr", {}, rPrChildren)] : []),
  el("w:t", {}, [], text),
]);

function makeCtx(overrides = {}) {
  return {
    env: {
      paragraphStyle: (id) => ({ id: id ?? "Normal", para: {}, run: { size: 24 } }),
      characterStyle: (_id, base) => base,
    },
    links: {},
    nextLabel: () => null,
    buildBlocks: () => [],
    inCell: false,
    pageLeft: 90,
    width: 600,
    overflowLeft: 90,
    overflowRight: 75,
    ...overrides,
  };
}

describe("safeHref — chỉ giữ đường dẫn http/https", () => {
  test("giữ http/https không phân biệt hoa thường và bỏ giao thức nguy hiểm hoặc rỗng", () => {
    assert.equal(safeHref("https://example.test/ho-so?id=1"), "https://example.test/ho-so?id=1");
    assert.equal(safeHref("HTTP://example.test/a"), "HTTP://example.test/a");
    for (const bad of ["javascript:alert(1)", "file:///etc/passwd", "data:text/html,<b>x</b>", "mailto:a@b.c", "/noi-bo", "", null, undefined]) {
      assert.equal(safeHref(bad), null, `phải bỏ: ${String(bad)}`);
    }
  });
});

describe("buildParagraph — dựng đoạn văn từ nút XML", () => {
  test("đoạn chỉ có chữ: giữ paraId, nội dung và cỡ chữ nền", () => {
    const p = el("w:p", { "w14:paraId": "AA01" }, [textRun("Chẩn đoán sơ bộ")]);
    const res = buildParagraph(p, makeCtx());
    assert.equal(res.block.type, "p");
    assert.equal(res.block.paraId, "AA01");
    assert.equal(res.styleId, "Normal");
    assert.equal(res.contextualId, null);
    assert.equal(res.block.inlines.length, 1);
    assert.equal(res.block.inlines[0].text, "Chẩn đoán sơ bộ");
    assert.equal(res.block.style.fontSize, "16px");
    assert.equal(res.block.style.minHeight, undefined);
    assert.equal(res.block.style.position, undefined);
  });

  test("chạy chữ đậm, nghiêng, màu, ẩn và ký tự gạch nối đặc biệt", () => {
    const styled = textRun("Đậm", [
      el("w:b"), el("w:i"), el("w:color", { "w:val": "1F3A93" }), el("w:sz", { "w:val": "20" }),
    ]);
    const hidden = textRun("Bị ẩn", [el("w:vanish")]);
    const superRun = textRun("2", [el("w:vertAlign", { "w:val": "superscript" }), el("w:sz", { "w:val": "12" })]);
    const special = el("w:r", {}, [el("w:noBreakHyphen"), el("w:softHyphen")]);
    const p = el("w:p", {}, [styled, hidden, superRun, special]);
    const { block } = buildParagraph(p, makeCtx());

    // Chạy có w:vanish bị bỏ hoàn toàn; chỉ số trên không kéo fontSize của thẻ p xuống 8px
    assert.equal(block.inlines.length, 4);
    assert.deepEqual(block.inlines[0].style, {
      fontFamily: '"Times New Roman", Times, serif',
      fontSize: "13.33px",
      fontWeight: 700,
      fontStyle: "italic",
      color: "#1F3A93",
    });
    assert.equal(block.inlines[1].style.verticalAlign, "super");
    assert.equal(block.inlines[2].text, "\u2011");
    assert.equal(block.inlines[3].text, "\u00ad");
    assert.equal(block.style.fontSize, "13.33px");
  });

  test("xuống dòng (w:cr, w:br thường) được giữ; ngắt trang/cột bị bỏ; tab đầu dòng và giữa dòng", () => {
    const pPr = el("w:pPr", {}, [
      el("w:ind", { "w:left": "300" }),
      el("w:tabs", {}, [el("w:tab", { "w:val": "left", "w:pos": "900" })]),
    ]);
    const run = el("w:r", {}, [
      el("w:tab"),
      el("w:t", {}, [], "A"),
      el("w:tab"),
      el("w:cr"),
      el("w:br"),
      el("w:br", { "w:type": "textWrapping" }),
      el("w:br", { "w:type": "page" }),
      el("w:br", { "w:type": "column" }),
    ]);
    const { block } = buildParagraph(el("w:p", {}, [pPr, run]), makeCtx());

    // Tab đầu dòng: (900 - 300) / 15 = 40px; tab giữa dòng: (720 / 2) / 15 = 24px
    assert.deepEqual(block.inlines.map((item) => item.type), ["tab", "text", "tab", "br", "br", "br"]);
    assert.equal(block.inlines[0].width, 40);
    assert.equal(block.inlines[2].width, 24);
  });

  test("liên kết hợp lệ được giữ href, đường dẫn nguy hiểm bị bỏ và vẫn giữ chữ", () => {
    const okLink = el("w:hyperlink", { "r:id": "r1" }, [textRun("Tài liệu")]);
    const badLink = el("w:hyperlink", { "r:id": "r2" }, [textRun("Bấm thử")]);
    const field = el("w:fldSimple", {}, [textRun("Trường")]);
    const ctx = makeCtx({ links: { r1: "https://example.test/guide", r2: "javascript:alert(1)" } });
    const { block } = buildParagraph(el("w:p", {}, [okLink, badLink, field]), ctx);

    assert.equal(block.inlines[0].href, "https://example.test/guide");
    assert.equal(block.inlines[1].text, "Bấm thử");
    assert.equal(block.inlines[1].href, undefined);
    assert.equal(block.inlines[2].text, "Trường");
    assert.equal(block.inlines[2].href, undefined);
  });

  test("căn lề, thụt dòng, khoảng cách trên/dưới và giới hạn lấn mép trái", () => {
    const pPr = el("w:pPr", {}, [
      el("w:jc", { "w:val": "center" }),
      el("w:ind", { "w:left": "300", "w:right": "150", "w:firstLine": "450" }),
      el("w:spacing", { "w:before": "120", "w:after": "180", "w:line": "360", "w:lineRule": "exact" }),
      el("w:contextualSpacing"),
    ]);
    const res = buildParagraph(el("w:p", {}, [pPr, textRun("Tiêu đề")]), makeCtx());
    assert.equal(res.block.style.textAlign, "center");
    assert.equal(res.block.style.marginLeft, "20px");
    assert.equal(res.block.style.marginRight, "10px");
    assert.equal(res.block.style.textIndent, "30px");
    assert.equal(res.block.style.paddingTop, "8px");
    assert.equal(res.block.style.paddingBottom, "12px");
    assert.equal(res.block.style.lineHeight, "24px");
    assert.equal(res.contextualId, "Normal");

    // Thụt lề âm quá khổ bị chặn ở -overflowLeft (-90px)
    const overflowP = el("w:p", {}, [el("w:pPr", {}, [el("w:ind", { "w:left": "-3000" })]), textRun("Lấn")]);
    assert.equal(buildParagraph(overflowP, makeCtx()).block.style.marginLeft, "-90px");
  });

  test("đoạn rỗng đặt minHeight theo lineHeight và lấy cỡ chữ từ dấu đoạn", () => {
    const pAuto = el("w:p", {}, [el("w:pPr", {}, [el("w:rPr", {}, [el("w:sz", { "w:val": "28" })])])]);
    const rAuto = buildParagraph(pAuto, makeCtx());
    assert.deepEqual(rAuto.block.inlines, []);
    assert.equal(rAuto.block.style.fontSize, "18.67px");
    assert.equal(rAuto.block.style.minHeight, "1.15em");

    const pExact = el("w:p", {}, [el("w:pPr", {}, [el("w:spacing", { "w:line": "300", "w:lineRule": "exact" })])]);
    assert.equal(buildParagraph(pExact, makeCtx()).block.style.minHeight, "20px");
  });

  test("đánh số đầu dòng và hình neo bật position: relative", () => {
    const labelNode = el("w:lvl", {}, [el("w:pPr", {}, [el("w:ind", { "w:left": "360", "w:hanging": "180" })])]);
    const anchorDrawing = el("w:drawing", {}, [
      el("wp:anchor", {}, [
        el("wp:extent", { cx: "952500", cy: "476250" }),
        el("a:blip", { "r:embed": "rImg1" }),
      ]),
    ]);
    const p = el("w:p", {}, [
      el("w:pPr", {}, [el("w:numPr", {}, [el("w:numId", { "w:val": "1" }), el("w:ilvl", { "w:val": "0" })])]),
      el("w:r", {}, [anchorDrawing]),
    ]);
    const ctx = makeCtx({ nextLabel: () => ({ text: "1.", node: labelNode }) });
    const { block } = buildParagraph(p, ctx);

    assert.equal(block.inlines[0].isMarker, true);
    assert.equal(block.inlines[0].text, "1.");
    assert.equal(block.inlines[0].style.minWidth, "12px");
    assert.equal(block.inlines[1].type, "image");
    assert.equal(block.style.position, "relative");
  });

  test("nút thiếu thuộc tính và chữ rỗng không ném lỗi", () => {
    const bare = { name: "w:p", attrs: "", children: [el("w:r", {}, [el("w:t")]), el("w:hyperlink", {}, [textRun("Không id")])], text: "" };
    const ctx = makeCtx({ links: undefined });
    const { block } = buildParagraph(bare, ctx);
    assert.equal(block.paraId, null);
    assert.equal(block.inlines.length, 1);
    assert.equal(block.inlines[0].text, "Không id");
    assert.equal(block.inlines[0].href, undefined);
  });
});
