// Kiểm thử T49 phần A: tờ giấy trên màn hình dựng từ đúng XML của file mẫu Word (mẫu trống và mẫu đã điền).

import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { composeLocalDraft } from "../lib/auto-draft/compose-local-draft.js";
import { SAMPLE_CASES } from "../lib/sample-cases.js";
import { prepareWordTemplateData } from "../lib/word-export/template-schema.js";
import { fillBadtTemplateXml } from "../lib/word-export/badt-fill.js";
import { buildSheetModel } from "../lib/word-preview/sheet-model.js";
import { getBadtTemplateParts } from "../lib/word-preview/template-parts.js";
import { decodeEntities, parseXml } from "../lib/word-preview/docx-xml.js";

const px = (value) => parseFloat(value ?? "0") || 0;
let parts;
let filledXml;
const models = {};

function fillCa002(templateXml) {
  const caseRecord = SAMPLE_CASES.find((item) => item.id === "CA-002");
  const sources = caseRecord.sampleSources;
  const { draft } = composeLocalDraft({
    caseRecord,
    speechText: sources.speech,
    handwritingText: sources.handwriting,
    doctorNote: sources.doctorNote,
    labItems: sources.labs,
  });
  const prepared = prepareWordTemplateData({
    caseRecord,
    doctorUser: { id: caseRecord.doctorId, role: "doctor", name: "BS Demo" },
    payload: { workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:30", mergedDraft: draft, labItems: sources.labs },
  });
  assert.equal(prepared.ok, true);
  return fillBadtTemplateXml(templateXml, prepared.data, { mode: "draft" });
}

const withoutFallback = (xml) => xml.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, "");
const wordTexts = (xml) => [...withoutFallback(xml).matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => decodeEntities(m[1])).filter(Boolean);

const cellsOf = (table) => table.rows.flatMap((row) => row.cells);

// Mọi chữ theo đúng thứ tự vẽ, kể cả trong ô bảng và khung chữ
function modelTexts(blocks) {
  return blocks.flatMap((block) => block.type === "table"
    ? cellsOf(block).flatMap((cell) => modelTexts(cell.blocks))
    : block.inlines.flatMap((item) => (item.type === "textbox" ? modelTexts(item.blocks) : item.type === "text" && !item.isMarker ? [item.text] : [])));
}

function allBlocks(blocks) {
  return blocks.flatMap((block) => [block, ...(block.type === "table"
    ? cellsOf(block).flatMap((cell) => allBlocks(cell.blocks))
    : block.inlines.flatMap((item) => (item.type === "textbox" ? allBlocks(item.blocks) : [])))]);
}
const collect = (model, type) => allBlocks(model.blocks).filter((block) => block.type === type);

const wrap = (body, sect = "") => `<w:document><w:body>${body}${sect}</w:body></w:document>`;
const build = (body, numberingXml = "", links = {}) =>
  buildSheetModel({ documentXml: wrap(body), stylesXml: parts.stylesXml, numberingXml: numberingXml || parts.numberingXml, links });

before(async () => {
  parts = await getBadtTemplateParts();
  filledXml = fillCa002(parts.documentXml);
  models.goc = [parts.documentXml, buildSheetModel(parts)];
  models.daDien = [filledXml, buildSheetModel({ ...parts, documentXml: filledXml })];
});

describe("T49-A — mô hình tờ giấy từ file mẫu Word", () => {
  test("1. mọi chữ w:t có đủ và đúng thứ tự, không nhân đôi nhánh Fallback", () => {
    for (const [name, [xml, model]] of Object.entries(models)) {
      const expected = wordTexts(xml);
      assert.ok(expected.length > 200, name);
      assert.deepEqual(modelTexts(model.blocks), expected, name);
    }
  });

  test("2. đủ tiêu đề ba phần A, B, C và mã ca giả ở bản đã điền", () => {
    for (const [name, [, model]] of Object.entries(models)) {
      const lines = collect(model, "p").map((p) => p.inlines.map((item) => item.text ?? "").join("").trim());
      const titles = ["I. HÀNH CHÍNH", "II. QUẢN LÝ NGƯỜI BỆNH", "III. CHẨN ĐOÁN", "IV. KẾT QUẢ ĐIỀU TRỊ", "A. Y HỌC HIỆN ĐẠI", "B. Y HỌC CỔ TRUYỀN", "C. ĐIỀU TRỊ", "III. DỰ HẬU"];
      const at = titles.map((title) => lines.findIndex((line) => line.startsWith(title)));
      assert.ok(at.every((index, i) => index >= 0 && (i === 0 || index > at[i - 1])), `${name}: ${at}`);
    }
    assert.ok(modelTexts(models.daDien[1].blocks).join("").includes("CA-002"));
  });

  test("3. số bảng, số ô, tổng cột mỗi hàng khớp XML; ô gộp dọc có rowSpan", () => {
    for (const [name, [xml, model]] of Object.entries(models)) {
      const clean = withoutFallback(xml);
      const tables = collect(model, "table");
      assert.equal(tables.length, clean.match(/<w:tbl>/g).length, name);
      const cells = tables.flatMap(cellsOf);
      const continued = (clean.match(/<w:vMerge\/>|<w:vMerge w:val="continue"\/>/g) ?? []).length;
      assert.equal(cells.length, clean.match(/<w:tc>/g).length - continued, name);
      for (const table of tables) {
        const area = cellsOf(table).reduce((sum, cell) => sum + cell.colSpan * cell.rowSpan, 0);
        assert.equal(area, table.columns.length * table.rows.length, name);
      }
    }
    const cell = (merge, text) => `<w:tc><w:tcPr>${merge}</w:tcPr><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:tc>`;
    const row = (merge, text) => `<w:tr>${cell(merge, text)}${cell("", "x")}</w:tr>`;
    const grid = '<w:tblGrid><w:gridCol w:w="1000"/><w:gridCol w:w="1000"/></w:tblGrid>';
    const [merged] = build(`<w:tbl><w:tblPr/>${grid}${row('<w:vMerge w:val="restart"/>', "gộp")}${row("<w:vMerge/>", "")}${row("<w:vMerge/>", "")}</w:tbl>`).blocks;
    assert.deepEqual(cellsOf(merged).map((item) => item.rowSpan), [3, 1, 1, 1]);
  });

  test("4. không bảng, đoạn hay hình nào vượt mép tờ giấy A4", () => {
    for (const [, model] of Object.values(models)) {
      const { width, paddingLeft, paddingRight } = model.page;
      assert.deepEqual(model.page, { width: 793.73, paddingTop: 66.67, paddingRight: 66.67, paddingBottom: 66.67, paddingLeft: 80 });
      for (const block of model.blocks) {
        const left = paddingLeft + px(block.style.marginLeft);
        assert.ok(left >= 0);
        if (block.type === "table") {
          assert.ok(left + px(block.style.width) <= width, `bảng rộng ${block.style.width}`);
          assert.ok(Math.abs(block.columns.reduce((a, b) => a + b, 0) - px(block.style.width)) < 0.1);
          continue;
        }
        assert.ok(px(block.style.marginRight) >= -paddingRight);
        for (const item of block.inlines) if (item.anchor) assert.ok(left + item.anchor.left + item.width <= width);
      }
    }
    // Bảng rộng hơn cả tờ giấy cũng bị thu lại
    const [table] = build('<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="20000"/></w:tblGrid><w:tr><w:tc><w:p/></w:tc></w:tr></w:tbl>').blocks;
    assert.ok(px(table.style.marginLeft) + px(table.style.width) <= 793.8);
  });

  test("5. giữ paraId duy nhất, ảnh có dữ liệu, liên kết chỉ http/https", () => {
    const [xml, model] = models.daDien;
    const ids = collect(model, "p").map((p) => p.paraId).filter(Boolean);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(ids.length, withoutFallback(xml).match(/<w:p [^>]*w14:paraId=/g).length);
    for (const id of ["76CA717E", "37080170", "492BF5DC"]) assert.ok(ids.includes(id), id);

    const inlines = collect(model, "p").flatMap((p) => p.inlines);
    const images = inlines.filter((item) => item.type === "image");
    assert.equal(images.length, 2);
    for (const image of images) assert.ok(parts.images[image.relId]);
    const links = inlines.filter((item) => item.href);
    assert.ok(links.length >= 1);
    for (const link of links) assert.match(link.href, /^https?:\/\//);
    const bad = build('<w:p><w:hyperlink r:id="x"><w:r><w:t>bấm</w:t></w:r></w:hyperlink></w:p>', "", { x: "javascript:alert(1)" });
    assert.equal(bad.blocks[0].inlines[0].href, undefined);
  });

  test("6. định dạng: kế thừa style, đậm/gạch chân/màu, khung xanh BẢN NHÁP, tô vàng", () => {
    const text = '<w:r><w:rPr><w:b/><w:u w:val="single"/><w:strike/><w:color w:val="FF0000"/><w:sz w:val="24"/></w:rPr><w:t>a</w:t></w:r>';
    const [p] = build(`<w:p>${text}<w:r><w:t>b</w:t></w:r><w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:t>c</w:t></w:r></w:p>`).blocks;
    assert.deepEqual(p.inlines[0].style, {
      fontFamily: '"Times New Roman", Times, serif', fontSize: "16px", fontWeight: 700, textDecoration: "underline line-through", color: "#FF0000",
    });
    assert.equal(p.inlines[1].style.fontSize, "16px"); // Normal của form = 12pt
    assert.match(p.inlines[1].style.fontFamily, /Times New Roman/);
    assert.equal(p.inlines[2].style.verticalAlign, "super");

    const boxes = collect(models.daDien[1], "p").filter((item) => item.style.backgroundColor === "#EEF3FB");
    assert.ok(boxes.length > 10);
    assert.match(boxes[0].style.borderLeft, /^4px solid #1F3A93$/);
    const yellow = collect(models.daDien[1], "p").flatMap((item) => item.inlines).filter((item) => item.style?.backgroundColor === "yellow");
    assert.ok(yellow.length > 0);
  });

  test("7. đánh số hiện thành chữ, đếm tiếp và bắt đầu lại đúng num", () => {
    const lvl = (n, fmt, text) => `<w:lvl w:ilvl="${n}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl>`;
    const abstract = (id, ...levels) => `<w:abstractNum w:abstractNumId="${id}">${levels.join("")}</w:abstractNum>`;
    const num = (id, ref) => `<w:num w:numId="${id}"><w:abstractNumId w:val="${ref}"/></w:num>`;
    const numbering = `<w:numbering>${abstract(0, lvl(0, "lowerLetter", "(%1)"), lvl(1, "lowerLetter", "%2."))}${abstract(1, lvl(0, "lowerLetter", "(%1)"))}${abstract(2, lvl(0, "bullet", "-"))}${num(1, 0)}${num(6, 1)}${num(10, 2)}</w:numbering>`;
    const item = (numId, level = 0) => `<w:p><w:pPr><w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="${numId}"/></w:numPr></w:pPr><w:r><w:t>x</w:t></w:r></w:p>`;
    const labels = (body) => build(body, numbering).blocks.map((block) => block.inlines[0].text);
    assert.deepEqual(labels(item(1) + item(1) + item(1, 1) + item(1) + item(6)), ["(a)", "(b)", "a.", "(c)", "(a)"]);
    assert.deepEqual(labels(item(10)), ["-"]);
    assert.equal(build(item(1), numbering).blocks[0].style.textIndent, "-24px");
  });

  test("8. XML hỏng báo lỗi rõ, chữ có ký tự đặc biệt được giải mã", () => {
    assert.throws(() => parseXml("<a><b></a>"), /không hợp lệ/);
    assert.throws(() => parseXml("<a>"), /không hợp lệ/);
    assert.equal(build("<w:p><w:r><w:t>&lt;b&gt; &amp;lt; &#233;</w:t></w:r></w:p>").blocks[0].inlines[0].text, "<b> &lt; é");
  });

  test("9. TemplateParts chỉ có phần của mẫu; route kiểm quyền trước và không cho cache dùng chung", async () => {
    assert.deepEqual(Object.keys(parts).sort(), ["documentXml", "images", "links", "numberingXml", "stylesXml", "watermark"]);
    assert.deepEqual(Object.keys(parts.images).sort(), ["rId7", "rId9"]);
    for (const src of Object.values(parts.images)) assert.match(src, /^data:image\/(png|jpeg);base64,/);
    assert.equal(parts.watermark, null); // form BADT không có hình chìm
    assert.equal(await getBadtTemplateParts(), parts);

    const route = readFileSync(new URL("../app/api/mau-word/route.js", import.meta.url), "utf8");
    assert.ok(route.indexOf("checkOcrDoctorAuth(user") < route.indexOf("await getBadtTemplateParts()"));
    assert.match(route, /private, max-age/);
    assert.doesNotMatch(route, /getCaseForUser|console\.|"[^"]*\bpublic\b/);
  });

  test("10. file chạy ở trình duyệt không kéo theo node:* hay process", () => {
    const seen = new Set();
    const visit = (url) => {
      if (seen.has(url.href)) return;
      seen.add(url.href);
      const code = readFileSync(url, "utf8");
      assert.doesNotMatch(code, /from "node:|\bprocess\.|new DOMParser/, url.pathname);
      for (const [, target] of code.matchAll(/from "(\.[^"]+)"/g)) visit(new URL(target, url));
    };
    visit(new URL("../lib/word-preview/sheet-model.js", import.meta.url));
    assert.ok(seen.size >= 7);
  });
});
