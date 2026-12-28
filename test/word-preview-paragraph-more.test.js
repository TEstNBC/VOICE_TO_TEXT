// Bổ sung ca kiểm thử cho buildParagraph (T87b): tab, thụt lề, đánh số, hình neo, liên kết lồng.
// Dữ liệu giả, tự dựng nút XML bằng object giống word-preview-paragraph.test.js.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { buildParagraph } from "../lib/word-preview/docx-paragraph.js";

// Dựng nút XML tối giản đúng hình dạng { name, attrs, children, text } như parseXml sinh ra
function el(name, attrs = {}, children = [], text = "") {
  const attrStr = Object.entries(attrs).map(([key, value]) => ` ${key}="${value}"`).join("");
  return { name, attrs: attrStr, children, text };
}

const textRun = (text) => el("w:r", {}, [el("w:t", {}, [], text)]);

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

// Đoạn có pPr và một chạy chỉ chứa tab đầu dòng; trả về độ rộng tab đó (px)
function leadingTabWidth(pPrChildren) {
  const p = el("w:p", {}, [el("w:pPr", {}, pPrChildren), el("w:r", {}, [el("w:tab")])]);
  return buildParagraph(p, makeCtx()).block.inlines[0].width;
}

const tabs = (...positions) => el("w:tabs", {}, positions.map((pos) => el("w:tab", { "w:val": "left", "w:pos": pos })));

describe("buildParagraph — tab đầu dòng", () => {
  test("điểm bắt đầu dòng tính cả firstLine và hanging", () => {
    // left 300 + firstLine 450 = 750; mốc 900 -> (900 - 750) / 15 = 10px
    assert.equal(leadingTabWidth([el("w:ind", { "w:left": "300", "w:firstLine": "450" }), tabs("900")]), 10);
    // left 900 - hanging 300 = 600; mốc 900 -> 300 / 15 = 20px
    assert.equal(leadingTabWidth([el("w:ind", { "w:left": "900", "w:hanging": "300" }), tabs("900")]), 20);
  });

  test("mốc tab trùng đúng điểm bắt đầu (pos === start) bị bỏ qua, lấy mốc kế tiếp", () => {
    // start = 300; mốc 300 không tính (điều kiện pos > start) -> dùng 900: 600 / 15 = 40px
    assert.equal(leadingTabWidth([el("w:ind", { "w:left": "300" }), tabs("300", "900")]), 40);
  });

  test("không có w:tabs: dùng bước mặc định 720 twip kế tiếp", () => {
    // start 300 -> mốc 720 -> 420 / 15 = 28px
    assert.equal(leadingTabWidth([el("w:ind", { "w:left": "300" })]), 28);
    // start đúng 720 -> sang mốc 1440 -> 720 / 15 = 48px
    assert.equal(leadingTabWidth([el("w:ind", { "w:left": "720" })]), 48);
    // start 0 -> mốc 720 -> 48px
    assert.equal(leadingTabWidth([]), 48);
  });
});

describe("buildParagraph — thụt lề và kiểu chữ của thẻ đoạn", () => {
  test("w:ind right âm quá khổ bị kẹp ở -overflowRight (-75px)", () => {
    const p = el("w:p", {}, [el("w:pPr", {}, [el("w:ind", { "w:right": "-3000" })]), textRun("Lấn phải")]);
    assert.equal(buildParagraph(p, makeCtx()).block.style.marginRight, "-75px");
  });

  test("thẻ đoạn có fontFamily lấy từ dấu đoạn", () => {
    const { block } = buildParagraph(el("w:p", {}, [textRun("Chữ")]), makeCtx());
    assert.equal(block.style.fontFamily, '"Times New Roman", Times, serif');
  });
});

describe("buildParagraph — đánh số", () => {
  const numPr = (numId) => el("w:pPr", {}, [el("w:numPr", {}, [el("w:numId", { "w:val": numId }), el("w:ilvl", { "w:val": "0" })])]);
  const labelNode = (indAttrs) => el("w:lvl", {}, [el("w:pPr", {}, [el("w:ind", indAttrs)])]);

  test("numId=0 nghĩa là không đánh số: không gọi nextLabel, không có nhãn", () => {
    let calls = 0;
    const ctx = makeCtx({ nextLabel: () => { calls += 1; return { text: "1.", node: labelNode({}) }; } });
    const { block } = buildParagraph(el("w:p", {}, [numPr("0"), textRun("Không nhãn")]), ctx);
    assert.equal(calls, 0);
    assert.equal(block.inlines.length, 1);
    assert.equal(block.inlines[0].isMarker, undefined);
  });

  test("nhãn không có hanging: chữ nhãn kèm một khoảng trắng và không có minWidth", () => {
    const ctx = makeCtx({ nextLabel: () => ({ text: "1.", node: labelNode({ "w:left": "360" }) }) });
    const { block } = buildParagraph(el("w:p", {}, [numPr("1"), textRun("Mục")]), ctx);
    assert.equal(block.inlines[0].isMarker, true);
    assert.equal(block.inlines[0].text, "1. ");
    assert.equal(block.inlines[0].style.minWidth, undefined);
  });
});

describe("buildParagraph — hình neo và liên kết lồng", () => {
  test("paraLeft của đoạn được truyền sang hình neo: left = posOffset - thụt lề đoạn", () => {
    const drawing = el("w:drawing", {}, [
      el("wp:anchor", {}, [
        el("wp:extent", { cx: "952500", cy: "476250" }),
        el("wp:positionH", { relativeFrom: "column" }, [el("wp:posOffset", {}, [], String(100 * 9525))]),
        el("wp:positionV", {}, [el("wp:posOffset", {}, [], "0")]),
        el("a:blip", { "r:embed": "rImg2" }),
      ]),
    ]);
    const p = el("w:p", {}, [el("w:pPr", {}, [el("w:ind", { "w:left": "300" })]), el("w:r", {}, [drawing])]);
    const { block } = buildParagraph(p, makeCtx());
    assert.equal(block.style.marginLeft, "20px");
    // 100 (posOffset) - 20 (marginLeft) = 80
    assert.equal(block.inlines[0].anchor.left, 80);
  });

  test("hyperlink lồng: phần lồng thiếu r:id hoặc có đường dẫn xấu kế thừa href của liên kết ngoài", () => {
    const ctx = makeCtx({ links: { out: "https://example.test/ngoai", bad: "javascript:alert(1)", inn: "https://example.test/trong" } });
    const noId = el("w:hyperlink", {}, [textRun("Không id")]);
    const bad = el("w:hyperlink", { "r:id": "bad" }, [textRun("Xấu")]);
    const good = el("w:hyperlink", { "r:id": "inn" }, [textRun("Tốt")]);
    const outer = el("w:hyperlink", { "r:id": "out" }, [textRun("Ngoài"), noId, bad, good]);
    const { block } = buildParagraph(el("w:p", {}, [outer]), ctx);
    assert.deepEqual(block.inlines.map((item) => item.href), [
      "https://example.test/ngoai",
      "https://example.test/ngoai",
      "https://example.test/ngoai",
      "https://example.test/trong",
    ]);
  });
});
