// Kiểm thử trực tiếp buildTable (dữ liệu giả mã ca CA-001, chuỗi XML ngắn).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { parseXml, child } from "../lib/word-preview/docx-xml.js";
import { getStyleEnv } from "../lib/word-preview/docx-styles.js";
import { buildTable } from "../lib/word-preview/docx-table.js";

const STYLES_XML = `
<w:styles>
  <w:style w:type="table" w:default="1" w:styleId="TableBase">
    <w:tblPr>
      <w:tblCellMar><w:top w:w="30"/><w:left w:w="60"/><w:bottom w:w="30"/><w:right w:w="60"/></w:tblCellMar>
      <w:tblBorders>
        <w:top w:val="single" w:sz="8" w:color="112233"/>
        <w:left w:val="single" w:sz="8" w:color="112233"/>
        <w:bottom w:val="single" w:sz="8" w:color="112233"/>
        <w:right w:val="single" w:sz="8" w:color="112233"/>
        <w:insideH w:val="dotted" w:sz="4" w:color="445566"/>
        <w:insideV w:val="dashed" w:sz="4" w:color="445566"/>
      </w:tblBorders>
    </w:tblPr>
  </w:style>
  <w:style w:type="table" w:styleId="TableChild">
    <w:basedOn w:val="TableBase"/>
    <w:tblPr>
      <w:tblCellMar><w:start w:w="90"/><w:end w:w="90"/></w:tblCellMar>
      <w:tblBorders><w:top w:val="double" w:sz="12" w:color="AA0000"/></w:tblBorders>
    </w:tblPr>
  </w:style>
</w:styles>`;

// Đọc chữ trực tiếp trong w:p/w:r/w:t của một ô để xác nhận buildBlocks nhận đúng nút ô
function readCellBlocks(cellNode, innerCtx) {
  const texts = [];
  for (const p of cellNode.children) {
    if (p.name !== "w:p") continue;
    const text = p.children.filter((r) => r.name === "w:r").map((r) => child(r, "w:t")?.text ?? "").join("");
    if (text) texts.push(text);
  }
  return [{ text: texts.join("|"), width: innerCtx.width, inCell: innerCtx.inCell, overflowLeft: innerCtx.overflowLeft }];
}

function makeCtx(overrides = {}) {
  return {
    env: getStyleEnv(STYLES_XML, null),
    buildBlocks: readCellBlocks,
    inCell: false,
    width: 600,
    overflowLeft: 90,
    overflowRight: 75,
    ...overrides,
  };
}

const parseTable = (xml) => child(parseXml(xml), "w:tbl");

describe("buildTable — cột, căn lề, thu phóng và bảng rỗng", () => {
  test("tính độ rộng cột, lề mặc định, thụt âm theo lề trái ô và truyền innerCtx đúng", () => {
    const tbl = parseTable(`<w:tbl>
      <w:tblGrid><w:gridCol w:w="1500"/><w:gridCol w:w="3000"/></w:tblGrid>
      <w:tr><w:trPr><w:trHeight w:val="300"/></w:trPr>
        <w:tc><w:p><w:r><w:t>CA-001</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Nội dung</w:t></w:r></w:p></w:tc>
      </w:tr></w:tbl>`);
    // Không có tblStyle -> rơi về TableBase (lề trái/phải 60 twip = 4px)
    const block = buildTable(tbl, makeCtx());
    assert.equal(block.type, "table");
    assert.deepEqual(block.columns, [100, 200]);
    assert.deepEqual(block.style, { borderCollapse: "collapse", tableLayout: "fixed", width: "300px", marginLeft: "-4px" });
    assert.equal(block.rows[0].height, 20);
    assert.deepEqual(block.rows[0].cells[0].blocks[0], { text: "CA-001", width: 92, inCell: true, overflowLeft: 4 });
    assert.equal(block.rows[0].cells[1].blocks[0].text, "Nội dung");
  });

  test("bảng theo phần trăm, căn giữa/phải và thu nhỏ khi cột vượt quá mép giấy", () => {
    const pctTbl = parseTable(`<w:tbl>
      <w:tblPr><w:tblW w:w="2500" w:type="pct"/><w:jc w:val="center"/></w:tblPr>
      <w:tblGrid><w:gridCol w:w="1500"/><w:gridCol w:w="1500"/></w:tblGrid>
      <w:tr><w:tc/><w:tc/></w:tr></w:tbl>`);
    // 2500/5000 = 50% của 600px = 300px, căn giữa -> marginLeft = (600 - 300) / 2 = 150px
    const pctBlock = buildTable(pctTbl, makeCtx());
    assert.deepEqual(pctBlock.columns, [150, 150]);
    assert.equal(pctBlock.style.width, "300px");
    assert.equal(pctBlock.style.marginLeft, "150px");

    const wideTbl = parseTable(`<w:tbl>
      <w:tblPr><w:jc w:val="end"/></w:tblPr>
      <w:tblGrid><w:gridCol w:w="9000"/><w:gridCol w:w="9000"/></w:tblGrid>
      <w:tr><w:tc/><w:tc/></w:tr></w:tbl>`);
    // Tổng 1200px vượt room = 600 + 10 - 2 - (-4) = 612px -> thu về 612px, căn phải -> -12px
    const wideBlock = buildTable(wideTbl, makeCtx({ overflowRight: 10 }));
    assert.deepEqual(wideBlock.columns, [306, 306]);
    assert.equal(wideBlock.style.width, "612px");
    assert.equal(wideBlock.style.marginLeft, "-12px");
  });

  test("bảng thiếu tblPr/tblGrid/gridCol width và chặn lề trái khi overflowLeft = 0", () => {
    const bare = parseTable("<w:tbl><w:tr><w:tc/></w:tr></w:tbl>");
    const envEmpty = getStyleEnv("<w:styles/>", null);
    const block = buildTable(bare, makeCtx({ env: envEmpty, overflowLeft: 0 }));
    assert.deepEqual(block.columns, []);
    assert.equal(block.style.width, "0px");
    assert.equal(block.style.marginLeft, undefined);
    assert.equal(block.rows[0].height, null);
    // Dùng DEFAULT_MARGINS (0, 108, 0, 108 twip = 0px 7.2px 0px 7.2px) và không viền
    assert.equal(block.rows[0].cells[0].style.padding, "0px 7.2px 0px 7.2px");
    assert.equal(block.rows[0].cells[0].style.borderTop, "none");
  });
});

describe("buildTable — kế thừa viền/lề, gộp ô và chống rò dữ liệu ngoài phạm vi", () => {
  test("kế thừa TableBase -> TableChild -> tblPr -> tcPr, viền ngoài/trong, vAlign và nền", () => {
    const tbl = parseTable(`
      <w:tbl>
        <w:tblPr><w:tblStyle w:val="TableChild"/></w:tblPr>
        <w:tblGrid><w:gridCol w:w="1500"/><w:gridCol w:w="1500"/></w:tblGrid>
        <w:tr>
          <w:tc>
            <w:tcPr>
              <w:tcBorders><w:left w:val="nil"/></w:tcBorders>
              <w:tcMar><w:top w:w="75"/></w:tcMar>
              <w:vAlign w:val="center"/>
              <w:shd w:fill="EFEFEF"/>
            </w:tcPr>
          </w:tc>
          <w:tc><w:tcPr><w:vAlign w:val="bottom"/><w:shd w:fill="auto"/></w:tcPr></w:tc>
        </w:tr>
        <w:tr><w:tc/><w:tc/></w:tr>
      </w:tbl>`);
    const { rows } = buildTable(tbl, makeCtx());
    const c00 = rows[0].cells[0].style;
    const c01 = rows[0].cells[1].style;
    const c10 = rows[1].cells[0].style;

    // c00: top lấy từ TableChild (double #AA0000), left bị tắt bằng nil, bottom/right lấy insideH/insideV
    assert.equal(c00.borderTop, "2px double #AA0000");
    assert.equal(c00.borderLeft, "none");
    assert.equal(c00.borderBottom, "1px dotted #445566");
    assert.equal(c00.borderRight, "1px dashed #445566");
    assert.equal(c00.padding, "5px 6px 2px 6px");
    assert.equal(c00.verticalAlign, "middle");
    assert.equal(c00.backgroundColor, "#EFEFEF");

    // c01: nền "auto" không tạo backgroundColor; c10: cạnh dưới lấy viền ngoài bottom
    assert.equal(c01.verticalAlign, "bottom");
    assert.equal(c01.backgroundColor, undefined);
    assert.equal(c10.borderBottom, "1.33px solid #112233");
  });

  test("gộp ngang gridSpan, gộp dọc vMerge, ô đệm gridBefore và bỏ thẻ xóa/Fallback", () => {
    const tbl = parseTable(`
      <w:tbl>
        <w:tblGrid><w:gridCol w:w="1500"/><w:gridCol w:w="1500"/><w:gridCol w:w="1500"/></w:tblGrid>
        <w:tr>
          <w:tc><w:tcPr><w:vMerge w:val="restart"/></w:tcPr><w:p><w:r><w:t>Nhóm A</w:t></w:r></w:p></w:tc>
          <w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr><w:p><w:r><w:t>CA-002</w:t></w:r></w:p></w:tc>
        </w:tr>
        <w:ins>
          <w:tr>
            <w:tc><w:tcPr><w:vMerge/></w:tcPr><w:p><w:r><w:t>Bị gộp</w:t></w:r></w:p></w:tc>
            <w:tc><w:p><w:r><w:t>Chi tiết</w:t></w:r></w:p></w:tc>
            <w:del><w:tc><w:p><w:r><w:t>Rò xóa</w:t></w:r></w:p></w:tc></w:del>
            <mc:AlternateContent><mc:Choice><w:tc><w:p><w:r><w:t>Giữ</w:t></w:r></w:p></w:tc></mc:Choice><mc:Fallback><w:tc><w:p><w:r><w:t>Rò fallback</w:t></w:r></w:p></w:tc></mc:Fallback></mc:AlternateContent>
          </w:tr>
        </w:ins>
        <w:tr>
          <w:trPr><w:gridBefore w:val="1"/></w:trPr>
          <w:tc><w:tcPr><w:gridSpan w:val="0"/></w:tcPr><w:p><w:r><w:t>Cuối</w:t></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>`);
    const { rows } = buildTable(tbl, makeCtx());
    assert.equal(rows.length, 3);
    // Hàng 0: ô đầu rowSpan = 2, ô sau colSpan = 2
    assert.equal(rows[0].cells[0].rowSpan, 2);
    assert.equal(rows[0].cells[1].colSpan, 2);
    // Hàng 1: bỏ ô vMerge continue, bỏ w:del và mc:Fallback -> còn đúng 2 ô
    assert.deepEqual(rows[1].cells.map((c) => c.blocks[0].text), ["Chi tiết", "Giữ"]);
    // Hàng 2: sinh ô đệm không viền do gridBefore = 1, gridSpan = 0 bị chặn tối thiểu là 1
    assert.equal(rows[2].cells[0].colSpan, 1);
    assert.deepEqual(rows[2].cells[0].blocks, []);
    assert.equal(rows[2].cells[0].style.borderTop, "none");
    assert.equal(rows[2].cells[1].colSpan, 1);
    assert.equal(rows[2].cells[1].blocks[0].text, "Cuối");
  });

  test("ô vMerge continue ở cột khác không làm ô restart bị kéo dài", () => {
    const tbl = parseTable(`<w:tbl><w:tblGrid><w:gridCol w:w="1500"/><w:gridCol w:w="1500"/></w:tblGrid>
      <w:tr><w:tc><w:tcPr><w:vMerge w:val="restart"/></w:tcPr><w:p/></w:tc><w:tc><w:p/></w:tc></w:tr>
      <w:tr><w:tc><w:p/></w:tc><w:tc><w:tcPr><w:vMerge/></w:tcPr><w:p/></w:tc></w:tr></w:tbl>`);
    // Ô continue nằm ở cột 1, ô restart nằm ở cột 0 nên rowSpan phải giữ 1
    assert.equal(buildTable(tbl, makeCtx()).rows[0].cells[0].rowSpan, 1);
  });
});
