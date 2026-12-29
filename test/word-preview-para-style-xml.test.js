// Test trực tiếp cho lib/word-preview/docx-para-style.js (readBorder, mergeParaProps, paraCss)
// và lib/word-preview/docx-xml.js (decodeEntities, parseXml, attr, numAttr, findDeep, unwrap).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { mergeParaProps, paraCss, readBorder } from "../lib/word-preview/docx-para-style.js";
import { attr, decodeEntities, findDeep, numAttr, parseXml, unwrap } from "../lib/word-preview/docx-xml.js";

// Dựng nút XML giả ngắn để truyền trực tiếp vào hàm cần kiểm
const xmlNode = (xml) => parseXml(xml).children[0];
const pPrNode = (inner) => xmlNode(`<w:pPr>${inner}</w:pPr>`);

describe("docx-para-style: readBorder, mergeParaProps và paraCss", () => {
  test("readBorder trả undefined khi thiếu nút/w:val, null khi nil/none, và tính đúng độ dày/màu/kiểu", () => {
    assert.equal(readBorder(null), undefined);
    assert.equal(readBorder(undefined), undefined);
    assert.equal(readBorder(xmlNode("<w:top/>")), undefined);
    assert.equal(readBorder(xmlNode('<w:top w:val=""/>')), undefined);
    assert.equal(readBorder(xmlNode('<w:top w:val="nil"/>')), null);
    assert.equal(readBorder(xmlNode('<w:bottom w:val="none" w:sz="12"/>')), null);

    // Nét mảnh dưới 1px kẹp tối thiểu 1px; màu auto rơi về #000000
    assert.deepEqual(readBorder(xmlNode('<w:top w:val="single"/>')), { width: 1, space: 0, css: "1px solid #000000" });
    assert.deepEqual(readBorder(xmlNode('<w:left w:val="dotted" w:sz="2" w:color="auto"/>')), { width: 1, space: 0, css: "1px dotted #000000" });
    assert.deepEqual(readBorder(xmlNode('<w:bottom w:val="double" w:sz="12" w:space="3" w:color="1a2b3c"/>')), { width: 2, space: 4, css: "2px double #1a2b3c" });
    assert.equal(readBorder(xmlNode('<w:right w:val="dashSmallGap" w:sz="6"/>')).css, "1px dashed #000000");
    assert.equal(readBorder(xmlNode('<w:right w:val="dotDash" w:sz="6"/>')).css, "1px dashed #000000");
    assert.equal(readBorder(xmlNode('<w:right w:val="thick" w:sz="18" w:color="FF00AA"/>')).css, "3px solid #FF00AA");
  });

  test("mergeParaProps kế thừa base không đột biến, đọc thụt lề (hanging ưu tiên firstLine), giãn đoạn và tab", () => {
    const base = { left: 120, align: "left", line: 240, lineRule: "auto", tabs: [720] };
    assert.equal(mergeParaProps(base, null), base);
    assert.equal(mergeParaProps(base, undefined), base);

    const merged = mergeParaProps(base, pPrNode('<w:jc w:val="center"/>'));
    assert.notEqual(merged, base);
    assert.deepEqual(merged, { ...base, align: "center" });
    assert.equal(base.align, "left");

    assert.deepEqual(mergeParaProps({}, pPrNode('<w:ind w:start="300" w:end="150" w:firstLine="240"/>')), { left: 300, right: 150, textIndent: 240 });
    assert.deepEqual(
      mergeParaProps({ left: 100, textIndent: 200 }, pPrNode('<w:ind w:left="0" w:start="500" w:right="60" w:end="90" w:hanging="180" w:firstLine="240"/>')),
      { left: 0, right: 60, textIndent: -180 },
    );

    assert.deepEqual(
      mergeParaProps({ before: 100, after: 100, shade: "#cccccc" }, pPrNode('<w:spacing w:before="40" w:beforeAutospacing="1" w:afterAutospacing="on" w:line="360"/><w:contextualSpacing/><w:jc w:val="both"/><w:shd w:fill="auto"/>')),
      { before: 280, after: 280, line: 360, lineRule: "auto", contextual: true, align: "justify", shade: null },
    );
    assert.deepEqual(
      mergeParaProps({ contextual: true, align: "right" }, pPrNode('<w:spacing w:before="120" w:after="60" w:line="280" w:lineRule="exact"/><w:contextualSpacing w:val="false"/><w:jc w:val="khong_hop_le"/><w:shd w:fill="EEF2FF"/>')),
      { before: 120, after: 60, line: 280, lineRule: "exact", contextual: false, align: "right", shade: "#EEF2FF" },
    );

    const withMeta = mergeParaProps(
      { tabs: [1440, 360] },
      pPrNode('<w:pBdr><w:top w:val="single" w:sz="12" w:color="223344"/><w:bottom w:val="nil"/></w:pBdr><w:numPr><w:numId w:val="7"/><w:ilvl w:val="2"/></w:numPr><w:tabs><w:tab w:val="left" w:pos="720"/><w:tab w:val="clear" w:pos="1440"/><w:tab w:val="right" w:pos="2160"/></w:tabs>'),
    );
    assert.deepEqual(withMeta.borders, { top: { width: 2, space: 0, css: "2px solid #223344" }, right: undefined, bottom: null, left: undefined });
    assert.equal(withMeta.numId, "7");
    assert.equal(withMeta.level, 2);
    assert.deepEqual(withMeta.tabs, [360, 720, 1440, 2160]);
  });

  test("paraCss tính lineHeight theo lineRule (exact, atLeast, auto, mặc định)", () => {
    const limits = { left: 0, right: 0 };
    assert.equal(paraCss({}, limits).lineHeight, 1.15);
    assert.equal(paraCss({ line: 360, lineRule: "exact" }, limits).lineHeight, "24px");
    assert.equal(paraCss({ line: 300, lineRule: "atLeast" }, limits).lineHeight, "20px");
    assert.equal(paraCss({ line: 360, lineRule: "auto" }, limits).lineHeight, 1.73);
  });

  test("paraCss chỉ trừ lề trái/phải theo viền đúng cạnh left/right, không đổi lề với top/bottom", () => {
    const limits = { left: 0, right: 0 };
    const bTopBot = { width: 2, space: 4, css: "2px solid #000000" };
    const bLeft = { width: 2, space: 4, css: "2px solid #111111" };
    const bRight = { width: 3, space: 5, css: "3px solid #222222" };

    // Viền trên/dưới chỉ thêm border và padding, giữ nguyên marginLeft/marginRight = 20px (300 twip)
    const topBot = paraCss({ left: 300, right: 300, borders: { top: bTopBot, bottom: bTopBot } }, limits);
    assert.equal(topBot.marginLeft, "20px");
    assert.equal(topBot.marginRight, "20px");
    assert.equal(topBot.paddingTop, "4px");
    assert.equal(topBot.paddingBottom, "4px");

    // Chỉ viền trái trừ marginLeft = 20 - (4 + 2) = 14px, marginRight giữ nguyên
    const leftOnly = paraCss({ left: 300, right: 300, borders: { left: bLeft } }, limits);
    assert.equal(leftOnly.marginLeft, "14px");
    assert.equal(leftOnly.marginRight, "20px");
    assert.equal(leftOnly.paddingLeft, "4px");

    // Chỉ viền phải trừ marginRight = 20 - (5 + 3) = 12px, marginLeft giữ nguyên
    const rightOnly = paraCss({ left: 300, right: 300, borders: { right: bRight } }, limits);
    assert.equal(rightOnly.marginLeft, "20px");
    assert.equal(rightOnly.marginRight, "12px");
    assert.equal(rightOnly.paddingRight, "5px");
  });
});

describe("docx-xml: decodeEntities, parseXml và các hàm phụ", () => {
  test("decodeEntities xử lý thực thể tên, mã thập phân/hex hợp lệ và trả rỗng khi mã <= 0 hoặc > 0x10ffff", () => {
    assert.equal(decodeEntities("không có thực thể"), "không có thực thể");
    assert.equal(decodeEntities("&amp;&lt;&gt;&quot;&apos;&khongCo;"), '&<>"\'&khongCo;');
    assert.equal(decodeEntities("&#65;&#x2013;&#1;"), "A–\u0001");
    assert.equal(decodeEntities("&#x10ffff;"), String.fromCodePoint(0x10ffff));
    // Mã số 0 và vượt ngưỡng Unicode 0x10ffff đều phải trả rỗng
    assert.equal(decodeEntities("&#0;&#x0;&#x110000;&#1114112;"), "");
  });

  test("parseXml bỏ qua chữ trước thẻ gốc, <?xml ?>, <!-- --> (kể cả > bên trong) và Fallback lồng nhau", () => {
    const doc = parseXml(
      '  chu-ngoai-goc  <?xml version="1.0" encoding="UTF-8"?>' +
        "<w:p><!-- ghi chu > bo qua -->" +
        "<mc:Fallback><mc:Fallback><w:r>bo1</w:r></mc:Fallback><w:r>bo2</w:r></mc:Fallback>" +
        "<mc:Fallback/><w:t>CA-001</w:t></w:p>",
    );
    assert.equal(doc.text, "");
    assert.equal(doc.children.length, 1);
    assert.equal(doc.children[0].children.length, 1);
    assert.equal(doc.children[0].children[0].text, "CA-001");

    // Bình luận cụt ở cuối tài liệu sau thẻ đã đóng -> dừng vòng lặp, giữ nút đã đọc
    assert.equal(parseXml("<w:p/><!-- cut").children.length, 1);
  });

  test("parseXml báo lỗi với Fallback thiếu thẻ đóng, XML cụt giữa thẻ, thẻ đóng sai tên hoặc thiếu thẻ đóng", () => {
    assert.throws(() => parseXml("<w:p><mc:Fallback><w:r>a</w:r></w:p>"), /thiếu thẻ đóng Fallback/);
    assert.throws(() => parseXml("<w:p><w:t"), /thẻ bị cắt/);
    assert.throws(() => parseXml("<w:p></w:r>"), /thẻ đóng không khớp/);
    assert.throws(() => parseXml("</w:p>"), /thẻ đóng không khớp/);
    assert.throws(() => parseXml("<w:p><w:t>a</w:t>"), /thiếu thẻ đóng/);
    assert.throws(() => parseXml("<w:p><!-- cut"), /thiếu thẻ đóng/);
  });

  test("parseXml giải mã thực thể trong chữ của thẻ (tên, thập phân, hex)", () => {
    const text = xmlNode("<w:r><w:t>A &amp; B &lt;ok&gt; &#7897; &#x1ED9;</w:t></w:r>").children[0].text;
    assert.equal(text, "A & B <ok> ộ ộ");
  });

  test("attr, numAttr, findDeep và unwrap hoạt động đúng với cấu trúc lồng nhau", () => {
    assert.equal(attr(null, "w:val"), null);
    assert.equal(attr(undefined, "w:val"), null);
    const node = xmlNode('<w:p w:val="" w:name="Bệnh án CA-001 &amp; &quot;Phụ lục&quot; &#x2013;"/>');
    assert.equal(attr(node, "w:val"), "");
    assert.equal(attr(node, "w:name"), 'Bệnh án CA-001 & "Phụ lục" –');
    assert.equal(attr(node, "val"), null);
    assert.equal(attr(node, "w:missing"), null);

    const nums = xmlNode('<w:ind w:left="0" w:hanging="-120" w:ratio="1.5" w:bad="auto" w:empty=""/>');
    assert.equal(numAttr(null, "w:left"), null);
    assert.equal(numAttr(nums, "w:left"), 0);
    assert.equal(numAttr(nums, "w:hanging"), -120);
    assert.equal(numAttr(nums, "w:ratio"), 1.5);
    assert.equal(numAttr(nums, "w:bad"), null);
    assert.equal(numAttr(nums, "w:empty"), null);
    assert.equal(numAttr(nums, "w:missing"), null);

    const tree = xmlNode('<w:p w:id="goc"><w:r><w:t w:id="dau">Một</w:t></w:r><w:t w:id="hai">Hai</w:t></w:p>');
    assert.equal(findDeep(null, "w:t"), null);
    assert.equal(findDeep(tree, "w:p"), null);
    assert.equal(findDeep(tree, "w:khongCo"), null);
    assert.equal(attr(findDeep(tree, "w:t"), "w:id"), "dau");
    assert.equal(findDeep(tree, "w:t").text, "Một");

    assert.deepEqual(unwrap(null), []);
    assert.deepEqual(unwrap(undefined), []);
    const para = xmlNode(
      '<w:p><w:r w:id="1"/><w:sdt><w:sdtPr><w:tag w:val="boQua"/></w:sdtPr><w:sdtContent><w:r w:id="2"/></w:sdtContent></w:sdt>' +
        '<w:sdt><w:sdtPr/></w:sdt><mc:AlternateContent><mc:Choice><w:ins><w:r w:id="3"/></w:ins></mc:Choice><mc:Fallback><w:r w:id="bo"/></mc:Fallback></mc:AlternateContent>' +
        '<w:smartTag><w:customXml><w:moveTo><w:r w:id="4"/></w:moveTo></w:customXml></w:smartTag></w:p>',
    );
    assert.deepEqual(unwrap(para).map((item) => attr(item, "w:id")), ["1", "2", "3", "4"]);

    const preset = [{ name: "truoc" }];
    const appended = unwrap(xmlNode('<w:p><w:r w:id="5"/></w:p>'), preset);
    assert.equal(appended, preset);
    assert.equal(appended.length, 2);
    assert.equal(attr(appended[1], "w:id"), "5");
  });
});
