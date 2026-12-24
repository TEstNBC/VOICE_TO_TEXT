// Dựng mô hình tờ giấy từ XML của file Word (mẫu gốc hoặc đã điền qua fillVietYTemplateXml).
// Hàm thuần, chạy ở trình duyệt sau mỗi lần nháp đổi: không node:*, không DOMParser, không đụng dữ liệu ngoài tham số.

import { at, child, numAttr, parseXml, unwrap } from "./docx-xml.js";
import { TWIP_TO_PX, round } from "./docx-run-style.js";
import { createNumberCounter, getStyleEnv } from "./docx-styles.js";
import { buildParagraph } from "./docx-paragraph.js";
import { buildTable } from "./docx-table.js";

// Khổ A4 và lề của mẫu, dùng khi XML thiếu w:sectPr
const DEFAULT_PAGE = { width: 11907, top: 720, right: 1138, bottom: 720, left: 1411 };

function readPage(body) {
  const section = child(body, "w:sectPr");
  const margins = child(section, "w:pgMar");
  const px = (value, fallback) => round((value ?? fallback) * TWIP_TO_PX);
  return {
    width: px(numAttr(child(section, "w:pgSz"), "w:w"), DEFAULT_PAGE.width),
    paddingTop: px(numAttr(margins, "w:top"), DEFAULT_PAGE.top),
    paddingRight: px(numAttr(margins, "w:right"), DEFAULT_PAGE.right),
    paddingBottom: px(numAttr(margins, "w:bottom"), DEFAULT_PAGE.bottom),
    paddingLeft: px(numAttr(margins, "w:left"), DEFAULT_PAGE.left),
  };
}

// Hai đoạn liền nhau cùng style có contextualSpacing thì bỏ khoảng cách ở giữa
function dropContextualSpacing(previous, current) {
  if (!previous) return;
  if (previous.contextualId && previous.contextualId === current.styleId) delete previous.block.style.paddingBottom;
  if (current.contextualId && current.contextualId === previous.styleId) delete current.block.style.paddingTop;
}

function buildBlocks(container, ctx) {
  const blocks = [];
  let previous = null;
  for (const node of unwrap(container)) {
    if (node.name === "w:p") {
      const current = buildParagraph(node, ctx);
      dropContextualSpacing(previous, current);
      blocks.push(current.block);
      previous = current;
    } else if (node.name === "w:tbl") {
      blocks.push(buildTable(node, ctx));
      previous = null;
    }
  }
  return blocks;
}

// links ({ [relId]: url }) là phần thêm ngoài hợp đồng: document.xml chỉ có r:id, địa chỉ thật nằm ở file rels
export function buildSheetModel({ documentXml, stylesXml, numberingXml, links = {} }) {
  const body = at(parseXml(documentXml), "w:document", "w:body");
  if (!body) throw new Error("File mẫu Word thiếu phần nội dung.");
  const env = getStyleEnv(stylesXml, numberingXml);
  const page = readPage(body);
  const ctx = {
    env,
    links,
    nextLabel: createNumberCounter(env.numbering),
    buildBlocks,
    inCell: false,
    pageLeft: page.paddingLeft,
    width: page.width - page.paddingLeft - page.paddingRight,
    // Phần được phép lấn ra lề giấy (thụt lề âm, bảng rộng), không bao giờ quá mép giấy
    overflowLeft: page.paddingLeft,
    overflowRight: page.paddingRight,
  };
  return { page, blocks: buildBlocks(body, ctx) };
}
