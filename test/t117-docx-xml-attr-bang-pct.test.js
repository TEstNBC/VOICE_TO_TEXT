// T117: bộ đọc xem trước Word đọc được thuộc tính nháy đơn và bảng theo % thiếu tblGrid không còn width 0px.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { attr, child, numAttr, parseXml } from "../lib/word-preview/docx-xml.js";
import { getStyleEnv } from "../lib/word-preview/docx-styles.js";
import { buildTable } from "../lib/word-preview/docx-table.js";

const xmlNode = (xml) => parseXml(xml).children[0];
const parseTable = (xml) => child(parseXml(xml), "w:tbl");
const STYLES_XML = `<w:styles><w:style w:type="table" w:default="1" w:styleId="TableBase">
  <w:tblPr><w:tblCellMar><w:left w:w="60"/><w:right w:w="60"/></w:tblCellMar></w:tblPr>
</w:style></w:styles>`;
const makeCtx = () => ({
  env: getStyleEnv(STYLES_XML, null),
  buildBlocks: (cell, inner) => [{ width: inner.width }],
  inCell: false,
  width: 600,
  overflowLeft: 90,
  overflowRight: 75,
});

describe("T117 - docx-xml đọc thuộc tính nháy đơn", () => {
  test("attr và numAttr đọc cả nháy đơn, nháy kép, khoảng trắng quanh dấu bằng", () => {
    const node = xmlNode(
      `<w:tc w:val='don' w:w = "1500" w:name='Bệnh án &amp; "Phụ lục"' w:empty='' w:flag/>`,
    );
    assert.equal(attr(node, "w:val"), "don");
    assert.equal(attr(node, "w:w"), "1500");
    assert.equal(numAttr(node, "w:w"), 1500);
    assert.equal(attr(node, "w:name"), 'Bệnh án & "Phụ lục"');
    assert.equal(attr(node, "w:empty"), "");
    assert.equal(attr(node, "w:flag"), null);
    assert.equal(attr(node, "w:missing"), null);
  });

  test("không đọc nhầm thuộc tính nằm bên trong giá trị thuộc tính khác hoặc trùng phần tên", () => {
    const node = xmlNode(`<w:p w:name='chua w:val="gia"' w:val2="khac" w:val="dung"/>`);
    assert.equal(attr(node, "w:val"), "dung");
    assert.equal(attr(node, "w:val2"), "khac");
    assert.equal(attr(xmlNode(`<w:p w:name='chua w:val="gia"'/>`), "w:val"), null);
  });
});

describe("T117 - bảng theo % thiếu tblGrid", () => {
  test("chia đều cột theo số cột thật, không còn width 0px và ô có bề rộng dùng được", () => {
    const tbl = parseTable(`<w:tbl>
      <w:tblPr><w:tblW w:w="5000" w:type="pct"/></w:tblPr>
      <w:tr>
        <w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr><w:p/></w:tc>
        <w:tc><w:p/></w:tc>
      </w:tr></w:tbl>`);
    const block = buildTable(tbl, makeCtx());
    assert.deepEqual(block.columns, [200, 200, 200]);
    assert.equal(block.style.width, "600px");
    assert.equal(block.rows[0].cells[0].colSpan, 2);
    assert.equal(block.rows[0].cells[0].blocks[0].width, 200 * 2 - 8);
    assert.equal(block.rows[0].cells[1].blocks[0].width, 200 - 8);
  });

  test("bảng có tblGrid vẫn co giãn theo % như cũ", () => {
    const tbl = parseTable(`<w:tbl>
      <w:tblPr><w:tblW w:w="2500" w:type="pct"/></w:tblPr>
      <w:tblGrid><w:gridCol w:w="1500"/><w:gridCol w:w="1500"/></w:tblGrid>
      <w:tr><w:tc><w:p/></w:tc><w:tc><w:p/></w:tc></w:tr></w:tbl>`);
    const block = buildTable(tbl, makeCtx());
    assert.deepEqual(block.columns, [150, 150]);
    assert.equal(block.style.width, "300px");
  });
});
