// Hàm dựng chuỗi XML WordprocessingML (đoạn, ô, bảng, khung xanh BẢN NHÁP) để chèn vào mẫu Word gốc Việt Y.
// Mọi văn bản đều được thoát ký tự XML; không dùng thư viện ngoài.

import { stripInvalidXmlChars, toSafeUnicode } from "./xml-sanitizer.js";

export const DRAFT_COLORS = {
  boxFill: "EEF3FB",
  boxText: "1F3A93",
  alertFill: "FBE4E4",
  yellowFill: "FFF3CD",
  lowFill: "E8F1FA",
  headFill: "DCE6F7",
  muted: "64748B",
};

const FONT = '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>';
// Cụm cần bác sĩ rà soát: tô vàng như yêu cầu mẫu
const MARKER_RE = /\[[^\]\n]*(?:\?|không\s+rõ|chờ\s+ghi\s+âm|chưa\s+có|BS\s|trống)[^\]\n]*\]/gi;

export function esc(text) {
  return toSafeUnicode(stripInvalidXmlChars(text, false))
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Một run văn bản với định dạng tối thiểu (cỡ chữ tính theo half-point)
export function run(text, { bold = false, italic = false, color = "", size = 22, highlight = false } = {}) {
  const rPr = `${FONT}${bold ? "<w:b/>" : ""}${italic ? "<w:i/>" : ""}${color ? `<w:color w:val="${color}"/>` : ""}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>${highlight ? '<w:highlight w:val="yellow"/>' : ""}`;
  return `<w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}

// Tách văn bản thành nhiều run, các thẻ [... ?] / [không rõ] / [chờ ghi âm] / [BS ...] được tô vàng
export function markerRuns(text, opts = {}) {
  const source = String(text ?? "");
  let out = "";
  let last = 0;
  for (const m of source.matchAll(MARKER_RE)) {
    if (m.index > last) out += run(source.slice(last, m.index), opts);
    out += run(m[0], { ...opts, highlight: true });
    last = m.index + m[0].length;
  }
  if (last < source.length) out += run(source.slice(last), opts);
  return out || run("", opts);
}

export function para(runsXml, { fill = "", borderLeft = "", jc = "", before = 0, after = 40, indent = 0, keepNext = false, pageBreakBefore = false } = {}) {
  const pBdr = borderLeft ? `<w:pBdr><w:left w:val="single" w:sz="24" w:space="6" w:color="${borderLeft}"/></w:pBdr>` : "";
  const shd = fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : "";
  const pPr = `<w:pPr>${keepNext ? "<w:keepNext/>" : ""}${pageBreakBefore ? "<w:pageBreakBefore/>" : ""}${pBdr}${shd}<w:spacing w:before="${before}" w:after="${after}"/>${indent ? `<w:ind w:left="${indent}"/>` : ""}${jc ? `<w:jc w:val="${jc}"/>` : ""}</w:pPr>`;
  return `<w:p>${pPr}${runsXml}</w:p>`;
}

// Khung xanh dương nhạt "BẢN NHÁP": tiêu đề nhỏ + mỗi dòng bản nháp một đoạn nền xanh, viền trái đậm
export function draftBox(title, lines) {
  const style = { fill: DRAFT_COLORS.boxFill, borderLeft: DRAFT_COLORS.boxText, indent: 120 };
  const head = para(run(`BẢN NHÁP · ${title}`, { bold: true, size: 18, color: DRAFT_COLORS.boxText }), { ...style, before: 60, after: 0, keepNext: true });
  const body = lines.map((line) => para(markerRuns(line, { size: 21, color: DRAFT_COLORS.boxText }), { ...style, after: 0 }));
  return head + body.join("") + para("", { after: 40 });
}

export function titleLine(text, color = DRAFT_COLORS.boxText, { pageBreakBefore = false } = {}) {
  return para(run(text, { bold: true, size: 24, color }), { before: 200, after: 80, keepNext: true, pageBreakBefore });
}

// Ô bảng: widths tính theo pct (tổng 5000 = 100%)
function cell(text, width, { fill = "", bold = false, color = "", jc = "", markers = false } = {}) {
  const shd = fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : "";
  const opts = { bold, color, size: 18 };
  const runs = markers ? markerRuns(text, opts) : run(text, opts);
  return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="pct"/>${shd}</w:tcPr>${para(runs, { jc, after: 0 })}</w:tc>`;
}

// Bảng đơn giản có viền; rows là mảng các hàng, mỗi ô là { text, fill, bold, color, jc }
export function simpleTable(widths, headerCells, rows) {
  const borders = ["top", "left", "bottom", "right", "insideH", "insideV"]
    .map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="BFC8D6"/>`).join("");
  const grid = widths.map((w) => `<w:gridCol w:w="${Math.round((w / 5000) * 9000)}"/>`).join("");
  const toRow = (cells, isHead) =>
    `<w:tr>${isHead ? "<w:trPr><w:tblHeader/></w:trPr>" : '<w:trPr><w:cantSplit/></w:trPr>'}${cells
      .map((c, i) => cell(c.text ?? "", widths[i], isHead ? { ...c, fill: DRAFT_COLORS.headFill, bold: true } : c))
      .join("")}</w:tr>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${borders}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${toRow(headerCells, true)}${rows.map((r) => toRow(r, false)).join("")}</w:tbl>${para("", { after: 40 })}`;
}
