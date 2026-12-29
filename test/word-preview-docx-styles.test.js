// Kiểm thử trực tiếp getStyleEnv và createNumberCounter (dữ liệu giả, chuỗi XML ngắn).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { createNumberCounter, getStyleEnv } from "../lib/word-preview/docx-styles.js";

const BASE_STYLES_XML = `
<w:styles>
  <w:docDefaults>
    <w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial"/><w:sz w:val="22"/><w:color w:val="111111"/></w:rPr></w:rPrDefault>
    <w:pPrDefault><w:pPr><w:spacing w:after="120"/></w:pPr></w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:pPr><w:jc w:val="left"/><w:ind w:left="150"/></w:pPr>
    <w:rPr><w:sz w:val="24"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:basedOn w:val="Normal"/>
    <w:pPr><w:spacing w:before="240"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="1F3A93"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="LoopA"><w:basedOn w:val="LoopB"/><w:rPr><w:i/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="LoopB"><w:basedOn w:val="LoopA"/><w:rPr><w:b/></w:rPr></w:style>
  <w:style w:type="character" w:styleId="CharBase"><w:rPr><w:i/><w:color w:val="AA0000"/></w:rPr></w:style>
  <w:style w:type="character" w:styleId="CharStrong">
    <w:basedOn w:val="CharBase"/>
    <w:rPr><w:b/></w:rPr>
  </w:style>
  <w:style w:type="table" w:default="1" w:styleId="TableNormal">
    <w:tblPr><w:tblCellMar><w:left w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr>
  </w:style>
  <w:style w:type="table" w:styleId="TableEmpty"/>
  <w:style w:type="table" w:styleId="TableGrid">
    <w:basedOn w:val="TableNormal"/>
    <w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4"/></w:tblBorders></w:tblPr>
  </w:style>
</w:styles>`;

const NUMBERING_XML = `
<w:numbering>
  <w:abstractNum w:abstractNumId="1">
    <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl>
    <w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="lowerLetter"/><w:lvlText w:val="%1.%2)"/></w:lvl>
  </w:abstractNum>
  <w:abstractNum w:abstractNumId="2">
    <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="\uf0b7"/></w:lvl>
    <w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="\ue123-"/></w:lvl>
  </w:abstractNum>
  <w:abstractNum w:abstractNumId="3">
    <w:lvl w:ilvl="0"><w:start w:val="4"/><w:numFmt w:val="upperRoman"/><w:lvlText w:val="%1."/></w:lvl>
    <w:lvl w:ilvl="1"><w:start w:val="26"/><w:numFmt w:val="upperLetter"/><w:lvlText w:val="(%2)"/></w:lvl>
    <w:lvl w:ilvl="2"><w:start w:val="5"/><w:numFmt w:val="decimalZero"/><w:lvlText w:val="%3"/></w:lvl>
    <w:lvl w:ilvl="3"><w:start w:val="1"/><w:numFmt w:val="none"/><w:lvlText w:val="CA-001-%4"/></w:lvl>
  </w:abstractNum>
  <w:num w:numId="10"><w:abstractNumId w:val="1"/></w:num>
  <w:num w:numId="11">
    <w:abstractNumId w:val="1"/>
    <w:lvlOverride w:ilvl="0"><w:startOverride w:val="3"/></w:lvlOverride>
    <w:lvlOverride w:ilvl="1">
      <w:lvl w:ilvl="1"><w:start w:val="2"/><w:numFmt w:val="lowerRoman"/><w:lvlText w:val="%1-%2"/></w:lvl>
    </w:lvlOverride>
  </w:num>
  <w:num w:numId="20"><w:abstractNumId w:val="2"/></w:num>
  <w:num w:numId="30"><w:abstractNumId w:val="3"/></w:num>
</w:numbering>`;

describe("getStyleEnv — nạp styles.xml, kế thừa basedOn và bộ nhớ đệm", () => {
  test("kế thừa docDefaults -> Normal -> Heading1 và rơi về Normal khi thiếu hoặc sai id", () => {
    const env = getStyleEnv(BASE_STYLES_XML, null);
    const h1 = env.paragraphStyle("Heading1");
    assert.equal(h1.id, "Heading1");
    assert.deepEqual(h1.run, { font: "Arial", size: 24, color: "1F3A93", bold: true });
    assert.deepEqual(h1.para, { after: 120, align: "left", left: 150, before: 240 });

    // Không rò thuộc tính của Heading1 sang Normal, và cache trả về cùng tham chiếu
    const normal = env.paragraphStyle("Normal");
    assert.equal(normal.run.bold, undefined);
    assert.equal(normal.run.color, "111111");
    assert.equal(env.paragraphStyle("KhongTonTai"), normal);
    assert.equal(env.paragraphStyle(null), normal);
    assert.equal(env.paragraphStyle(undefined), normal);
  });

  test("vòng lặp basedOn dừng an toàn, styles rỗng không ném lỗi và cache đổi theo tham số", () => {
    const env1 = getStyleEnv(BASE_STYLES_XML, null);
    assert.equal(getStyleEnv(BASE_STYLES_XML, null), env1);
    const loop = env1.paragraphStyle("LoopA");
    assert.equal(loop.run.bold, true);
    assert.equal(loop.run.italic, true);

    const env2 = getStyleEnv(BASE_STYLES_XML, NUMBERING_XML);
    assert.notEqual(env2, env1);

    const emptyEnv = getStyleEnv("<w:styles/>", "");
    assert.equal(emptyEnv.paragraphStyle("BatKy").id, null);
    assert.deepEqual(emptyEnv.paragraphStyle("BatKy").run, {});
    assert.deepEqual(emptyEnv.paragraphStyle("BatKy").para, {});
    assert.deepEqual(emptyEnv.tableStyle("BatKy"), []);
    assert.equal(emptyEnv.numbering.nums.size, 0);
  });

  test("characterStyle kế thừa chuỗi basedOn, không sửa base và trả nguyên base khi thiếu id", () => {
    const env = getStyleEnv(BASE_STYLES_XML, null);
    const base = { font: "Times New Roman", size: 24 };
    assert.equal(env.characterStyle(null, base), base);
    assert.equal(env.characterStyle("", base), base);
    assert.equal(env.characterStyle("KhongCo", base), base);

    const merged = env.characterStyle("CharStrong", base);
    assert.deepEqual(merged, { font: "Times New Roman", size: 24, italic: true, color: "AA0000", bold: true });
    assert.equal(base.bold, undefined);
  });

  test("tableStyle trả danh sách w:tblPr theo thứ tự cha trước con sau và lọc style không có tblPr", () => {
    const env = getStyleEnv(BASE_STYLES_XML, null);
    const grid = env.tableStyle("TableGrid");
    assert.equal(grid.length, 2);
    assert.equal(grid[0].children[0].name, "w:tblCellMar");
    assert.equal(grid[1].children[0].name, "w:tblBorders");

    // Style không có w:tblPr trả mảng rỗng; id không tồn tại rơi về TableNormal
    assert.deepEqual(env.tableStyle("TableEmpty"), []);
    assert.equal(env.tableStyle("KhongCo").length, 1);
    assert.equal(env.tableStyle(null).length, 1);
  });
});

describe("createNumberCounter — đánh số đa cấp, override và ký hiệu đầu dòng", () => {
  test("trả null khi thiếu numbering, sai numId hoặc cấp không tồn tại", () => {
    const emptyCounter = createNumberCounter(getStyleEnv("<w:styles/>", null).numbering);
    assert.equal(emptyCounter("10", 0), null);

    const counter = createNumberCounter(getStyleEnv(BASE_STYLES_XML, NUMBERING_XML).numbering);
    assert.equal(counter("999", 0), null);
    assert.equal(counter("10", 5), null);
    assert.equal(counter(null, 0), null);
  });

  test("đánh số đa cấp, tự reset cấp con khi quay lên cấp cha và độc lập giữa hai bộ đếm", () => {
    const { numbering } = getStyleEnv(BASE_STYLES_XML, NUMBERING_XML);
    const c1 = createNumberCounter(numbering);
    const c2 = createNumberCounter(numbering);

    assert.equal(c1("10").text, "1.");
    assert.equal(c1("10", 1).text, "1.a)");
    assert.equal(c1("10", 1).text, "1.b)");
    assert.equal(c1("10", 0).text, "2.");
    // Cấp 1 phải bắt đầu lại từ a sau khi cấp 0 tăng
    assert.equal(c1("10", 1).text, "2.a)");
    // Bộ đếm thứ hai không bị ảnh hưởng bởi bộ đếm thứ nhất
    assert.equal(c2("10", 0).text, "1.");
  });

  test("startOverride chỉ reset đúng 1 lần và lvlOverride thay thế định dạng cấp tương ứng", () => {
    const counter = createNumberCounter(getStyleEnv(BASE_STYLES_XML, NUMBERING_XML).numbering);
    assert.equal(counter("11", 0).text, "3.");
    assert.equal(counter("11", 0).text, "4.");
    // Cấp 1 của numId 11 bị ghi đè sang lowerRoman bắt đầu từ 2, không rò mẫu của numId 10
    const sub1 = counter("11", 1);
    assert.equal(sub1.text, "4-ii");
    assert.equal(sub1.node.name, "w:lvl");
    assert.equal(counter("11", 1).text, "4-iii");
  });

  test("các định dạng La Mã, chữ cái vượt Z, decimalZero, none và bullet vùng mã riêng", () => {
    const counter = createNumberCounter(getStyleEnv(BASE_STYLES_XML, NUMBERING_XML).numbering);
    assert.equal(counter("30", 0).text, "IV.");
    assert.equal(counter("30", 0).text, "V.");
    assert.equal(counter("30", 1).text, "(Z)");
    assert.equal(counter("30", 1).text, "(AA)");
    assert.equal(counter("30", 2).text, "05");
    assert.equal(counter("30", 3).text, "CA-001-");

    // Bullet Wingdings đã biết đổi đúng ký hiệu; ký tự PUA lạ đổi thành "•", dấu "-" giữ nguyên
    assert.equal(counter("20", 0).text, "•");
    assert.equal(counter("20", 1).text, "•-");
  });
});
