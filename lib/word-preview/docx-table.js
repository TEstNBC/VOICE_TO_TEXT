// Bảng Word (w:tbl) -> Block { type: "table", style, columns, rows }.
// Bảng nổi (w:tblpPr) cũng vẽ trong dòng, đúng thứ tự xuất hiện trong tài liệu.

import { at, attr, child, numAttr, unwrap, val } from "./docx-xml.js";
import { TWIP_TO_PX, round, shadeColor } from "./docx-run-style.js";
import { readBorder } from "./docx-para-style.js";

const SIDES = ["top", "right", "bottom", "left"];
const DEFAULT_MARGINS = { top: 0, right: 108, bottom: 0, left: 108 };
// Chừa một chút để viền ngoài của bảng không dính sát mép giấy
const EDGE_GAP = 2;

function readMargins(node, base) {
  const read = (side, alias) => numAttr(child(node, `w:${side}`) ?? child(node, `w:${alias}`), "w:w") ?? base[side];
  return node ? { top: read("top"), right: read("right", "end"), bottom: read("bottom"), left: read("left", "start") } : base;
}

function readBorders(node, base = {}) {
  const next = { ...base };
  for (const side of [...SIDES, "insideH", "insideV"]) {
    const border = readBorder(child(node, `w:${side}`));
    if (border !== undefined) next[side] = border;
  }
  return next;
}

// Đếm số cột thật từ các hàng (dùng khi bảng khai theo % nhưng thiếu tblGrid)
function countColumns(rows) {
  let count = 0;
  for (const row of rows) for (const cell of row.cells) count = Math.max(count, cell.column + cell.colSpan);
  return count;
}

// Độ rộng cột theo tblGrid; bảng khai theo % thì kéo theo vùng chữ, bảng quá rộng thì thu lại vừa mép giấy
function layoutColumns(node, tblPr, margins, ctx, columnCount = 0) {
  let columns = (child(node, "w:tblGrid")?.children ?? []).filter((col) => col.name === "w:gridCol").map((col) => (numAttr(col, "w:w") ?? 0) * TWIP_TO_PX);
  let total = columns.reduce((sum, width) => sum + width, 0);
  const width = child(tblPr, "w:tblW");
  const isPercent = attr(width, "w:type") === "pct";
  const percent = isPercent ? (numAttr(width, "w:w") ?? 0) / 5000 : 0;
  // Mẫu chạy chế độ tương thích Word 2010: mép bảng lùi ra ngoài đúng bằng lề ô để chữ trong ô thẳng hàng với đoạn văn
  const indent = numAttr(child(tblPr, "w:tblInd"), "w:w") ?? 0;
  const align = val(tblPr, "w:jc");
  let left = Math.max(-ctx.overflowLeft, (indent - margins.left) * TWIP_TO_PX);
  const room = ctx.width + ctx.overflowRight - EDGE_GAP - left;
  const target = Math.min(room, percent ? ctx.width * percent : total);
  // Bảng theo % thiếu tblGrid: chia đều bề rộng mục tiêu cho số cột thật thay vì để width 0px
  if (!columns.length && percent > 0 && columnCount > 0) {
    columns = Array.from({ length: columnCount }, () => target / columnCount);
    total = target;
  } else if (total > 0 && target !== total) {
    columns = columns.map((col) => (col * target) / total);
    total = target;
  }
  if (align === "center") left = (ctx.width - total) / 2;
  if (align === "right" || align === "end") left = ctx.width - total;
  return { columns: columns.map(round), left: round(left), total: round(total) };
}

// Trải các hàng thành ô có vị trí cột, để tính rowSpan của ô gộp dọc
function readRows(node) {
  return unwrap(node).filter((row) => row.name === "w:tr").map((row) => {
    let column = numAttr(at(row, "w:trPr", "w:gridBefore"), "w:val") ?? 0;
    const cells = unwrap(row).filter((cell) => cell.name === "w:tc").map((cell) => {
      const tcPr = child(cell, "w:tcPr");
      const merge = child(tcPr, "w:vMerge");
      const item = { node: cell, tcPr, column, colSpan: Math.max(1, numAttr(child(tcPr, "w:gridSpan"), "w:val") ?? 1), merge: merge ? attr(merge, "w:val") ?? "continue" : null };
      column += item.colSpan;
      return item;
    });
    return { height: numAttr(at(row, "w:trPr", "w:trHeight"), "w:val"), cells };
  });
}

function rowSpanOf(rows, rowIndex, cell) {
  let span = 1;
  if (cell.merge !== "restart") return span;
  while (rows[rowIndex + span]?.cells.some((item) => item.column === cell.column && item.merge === "continue")) span += 1;
  return span;
}

function cellCss(cell, margins, borders, edges) {
  const own = readBorders(child(cell.tcPr, "w:tcBorders"));
  const inherited = {
    top: edges.top ? borders.top : borders.insideH,
    bottom: edges.bottom ? borders.bottom : borders.insideH,
    left: edges.left ? borders.left : borders.insideV,
    right: edges.right ? borders.right : borders.insideV,
  };
  const css = {
    padding: SIDES.map((side) => `${round(margins[side] * TWIP_TO_PX)}px`).join(" "),
    verticalAlign: { center: "middle", bottom: "bottom" }[val(cell.tcPr, "w:vAlign")] ?? "top",
  };
  for (const side of SIDES) {
    const border = own[side] === undefined ? inherited[side] : own[side];
    css[`border${side[0].toUpperCase()}${side.slice(1)}`] = border ? border.css : "none";
  }
  const shade = shadeColor(cell.tcPr);
  if (shade) css.backgroundColor = shade;
  return css;
}

export function buildTable(node, ctx) {
  const tblPr = child(node, "w:tblPr");
  let margins = DEFAULT_MARGINS;
  let borders = {};
  for (const props of [...ctx.env.tableStyle(val(tblPr, "w:tblStyle")), tblPr]) {
    margins = readMargins(child(props, "w:tblCellMar"), margins);
    borders = readBorders(child(props, "w:tblBorders"), borders);
  }
  const source = readRows(node);
  const { columns, left, total } = layoutColumns(node, tblPr, margins, ctx, countColumns(source));
  const lastColumn = columns.length;

  const rows = source.map((row, rowIndex) => {
    const cells = [];
    if (row.cells[0]?.column > 0) {
      cells.push({ colSpan: row.cells[0].column, rowSpan: 1, style: { borderTop: "none", borderRight: "none", borderBottom: "none", borderLeft: "none", padding: 0 }, blocks: [] });
    }
    for (const cell of row.cells) {
      if (cell.merge === "continue") continue;
      const rowSpan = rowSpanOf(source, rowIndex, cell);
      const end = cell.column + cell.colSpan;
      const edges = { top: rowIndex === 0, bottom: rowIndex + rowSpan >= source.length, left: cell.column === 0, right: end >= lastColumn };
      const cellMargins = readMargins(child(cell.tcPr, "w:tcMar"), margins);
      const outer = columns.slice(cell.column, end).reduce((sum, width) => sum + width, 0);
      const width = Math.max(0, outer - (cellMargins.left + cellMargins.right) * TWIP_TO_PX);
      // Trong ô: thụt lề âm chỉ được lấn vào lề trái của ô, không tràn qua ô bên cạnh
      const inner = { ...ctx, inCell: true, width, overflowLeft: cellMargins.left * TWIP_TO_PX, overflowRight: 0 };
      cells.push({ colSpan: cell.colSpan, rowSpan, style: cellCss(cell, cellMargins, borders, edges), blocks: ctx.buildBlocks(cell.node, inner) });
    }
    return { height: row.height === null ? null : round(row.height * TWIP_TO_PX), cells };
  });

  const style = { borderCollapse: "collapse", tableLayout: "fixed", width: `${total}px` };
  if (left) style.marginLeft = `${left}px`;
  return { type: "table", style, columns, rows };
}
