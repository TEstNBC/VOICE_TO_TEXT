// Công cụ sửa word/document.xml của mẫu gốc theo điểm neo w14:paraId (chuỗi, không cần DOM).
// Mỗi hàm trả về chuỗi XML mới; nếu không tìm thấy neo thì trả nguyên văn (không làm hỏng mẫu).

import { esc } from "./ooxml-xml.js";

const TC_ORDER_AFTER_SHD = ["<w:noWrap", "<w:tcMar", "<w:textDirection", "<w:tcFitText", "<w:vAlign", "<w:hideMark"];

// Tìm đoạn <w:p ...>...</w:p> theo paraId đầu tiên
function findPara(xml, paraId) {
  const at = xml.indexOf(`w14:paraId="${paraId}"`);
  if (at < 0) return null;
  const start = xml.lastIndexOf("<w:p ", at);
  const end = xml.indexOf("</w:p>", at) + "</w:p>".length;
  return start < 0 || end < 6 ? null : { start, end };
}

// Lấy cỡ chữ (sz) của dấu đoạn để run mới đồng cỡ với ô mẫu
function baseSize(paraXml) {
  return paraXml.match(/<w:pPr>[\s\S]*?<w:sz w:val="(\d+)"/)?.[1] ?? "";
}

// Dựng run theo kiểu ô mẫu gốc: Times New Roman, giữ cỡ chữ của đoạn, tùy chọn tô vàng / đậm / màu
function cellRun(text, { size, bold, color, highlight }) {
  const rPr = `<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>${bold ? "<w:b/>" : ""}${color ? `<w:color w:val="${color}"/>` : ""}${size ? `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>` : ""}${highlight ? '<w:highlight w:val="yellow"/>' : ""}`;
  return `<w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}

// Đặt (hoặc nối thêm) văn bản cho đoạn neo; giữ pPr gốc. append=true giữ chữ gợi ý gốc và nối thêm run.
export function setParaText(xml, paraId, text, { append = false, bold = false, color = "", highlight = false } = {}) {
  const range = findPara(xml, paraId);
  if (!range) return xml;
  const paraXml = xml.slice(range.start, range.end);
  const openEnd = paraXml.indexOf(">") + 1;
  const pPr = paraXml.match(/^<w:p [^>]*>(<w:pPr>[\s\S]*?<\/w:pPr>)/)?.[1] ?? "";
  const existing = paraXml.slice(openEnd + pPr.length, paraXml.length - "</w:p>".length);
  const run = cellRun(text, { size: baseSize(paraXml), bold, color, highlight });
  const next = `${paraXml.slice(0, openEnd)}${pPr}${append ? existing : ""}${run}</w:p>`;
  return xml.slice(0, range.start) + next + xml.slice(range.end);
}

// Tô nền ô bảng chứa đoạn neo (chèn <w:shd> đúng thứ tự trong <w:tcPr>)
export function shadeCellOfPara(xml, paraId, fill) {
  const range = findPara(xml, paraId);
  if (!range || !fill) return xml;
  const tcStart = xml.lastIndexOf("<w:tc>", range.start);
  const tcPrEnd = xml.indexOf("</w:tcPr>", tcStart);
  if (tcStart < 0 || tcPrEnd < 0 || tcPrEnd > range.start) return xml;
  const tcPr = xml.slice(tcStart, tcPrEnd).replace(/<w:shd [^>]*\/>/, "");
  const shd = `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>`;
  const cut = TC_ORDER_AFTER_SHD.map((tag) => tcPr.indexOf(tag)).filter((i) => i >= 0).sort((a, b) => a - b)[0];
  const newPr = cut === undefined ? tcPr + shd : tcPr.slice(0, cut) + shd + tcPr.slice(cut);
  return xml.slice(0, tcStart) + newPr + xml.slice(tcPrEnd);
}

// Bỏ thụt lề phải âm của đoạn neo: thụt âm làm chữ tràn qua mép ô bảng và bị cắt
export function clearNegativeRightIndent(xml, paraId) {
  const range = findPara(xml, paraId);
  if (!range) return xml;
  const next = xml.slice(range.start, range.end).replace(/(<w:ind\b[^>]*?w:right=")-\d+"/, '$10"');
  return xml.slice(0, range.start) + next + xml.slice(range.end);
}

// Đưa bảng nổi (w:tblpPr) chứa đoạn neo về nằm trong dòng, để đoạn chèn quanh bảng giữ đúng thứ tự
export function unfloatTableOfPara(xml, paraId) {
  const range = findPara(xml, paraId);
  if (!range) return xml;
  const start = xml.lastIndexOf("<w:tbl>", range.start);
  const end = xml.indexOf("</w:tblPr>", start);
  if (start < 0 || end < 0) return xml;
  return xml.slice(0, start) + xml.slice(start, end).replace(/<w:tblpPr\b[^>]*\/>/, "") + xml.slice(end);
}

// Giữ bảng chứa đoạn neo liền một khối và đi cùng tiêu đề đứng trước: keepNext cho tiêu đề và mọi hàng trừ hàng cuối
export function keepTableWithHeading(xml, headingParaId, cellParaId) {
  const heading = findPara(xml, headingParaId);
  const cell = findPara(xml, cellParaId);
  if (!heading || !cell) return xml;
  const start = xml.lastIndexOf("<w:tbl>", cell.start);
  const lastRow = xml.lastIndexOf("<w:tr ", xml.indexOf("</w:tbl>", cell.start));
  if (start < heading.end || lastRow < start) return xml;
  const keep = (part) => part.replace(/(<w:p [^>]*[^/]><w:pPr>(?:<w:pStyle [^>]*\/>)?)(?!<w:keepNext\/>)/g, "$1<w:keepNext/>");
  return xml.slice(0, heading.start) + keep(xml.slice(heading.start, lastRow)) + xml.slice(lastRow);
}

export function insertAfterPara(xml, paraId, fragment) {
  const range = findPara(xml, paraId);
  return range && fragment ? xml.slice(0, range.end) + fragment + xml.slice(range.end) : xml;
}

export function insertBeforePara(xml, paraId, fragment) {
  const range = findPara(xml, paraId);
  return range && fragment ? xml.slice(0, range.start) + fragment + xml.slice(range.start) : xml;
}

// Bỏ các đoạn rỗng (không có run, hình, ngắt section) nằm liền trước <w:sectPr> cuối; không đụng đoạn có chữ
export function trimEmptyParasBeforeSectPr(xml) {
  const at = xml.lastIndexOf("<w:sectPr");
  if (at < 0) return xml;
  let end = at;
  for (;;) {
    if (!xml.slice(0, end).endsWith("</w:p>")) break;
    const start = xml.lastIndexOf("<w:p ", end - 1);
    if (start < 0 || /<w:(?:r|hyperlink|sectPr|fldSimple|bookmarkStart|sdt)[ >/]|<\/w:p>[\s\S]/.test(xml.slice(start, end))) break;
    end = start;
  }
  return xml.slice(0, end) + xml.slice(at);
}

// Lấy XML của một đoạn theo paraId (trả chuỗi rỗng nếu không thấy neo)
export function getParaXml(xml, paraId) {
  const range = findPara(xml, paraId);
  return range ? xml.slice(range.start, range.end) : "";
}

// Thay trọn vẹn XML của đoạn neo (trả nguyên văn nếu không thấy neo)
export function replaceParaXml(xml, paraId, nextParaXml) {
  const range = findPara(xml, paraId);
  return range ? xml.slice(0, range.start) + nextParaXml + xml.slice(range.end) : xml;
}

// Lấy cỡ chữ (half-point) của đoạn neo; dùng fallback khi đoạn kế thừa style mặc định
export function getParaSize(xml, paraId, fallback = 24) {
  return Number(baseSize(getParaXml(xml, paraId))) || fallback;
}

// Xóa toàn bộ nội dung chữ trong đoạn neo nhưng giữ nguyên <w:pPr> (dùng xóa chữ mẫu ở chế độ final)
export function clearParaText(xml, paraId) {
  const range = findPara(xml, paraId);
  if (!range) return xml;
  const paraXml = xml.slice(range.start, range.end);
  const openEnd = paraXml.indexOf(">") + 1;
  const pPr = paraXml.match(/^<w:p [^>]*>(<w:pPr>[\s\S]*?<\/w:pPr>)/)?.[1] ?? "";
  return xml.slice(0, range.start) + `${paraXml.slice(0, openEnd)}${pPr}</w:p>` + xml.slice(range.end);
}

// Thay hoặc nối trực tiếp các <w:r> đã định dạng sẵn vào đoạn neo, giữ nguyên <w:pPr> gốc
export function setParaRuns(xml, paraId, runsXml, { append = false } = {}) {
  const range = findPara(xml, paraId);
  if (!range) return xml;
  const paraXml = xml.slice(range.start, range.end);
  const openEnd = paraXml.indexOf(">") + 1;
  const pPr = paraXml.match(/^<w:p [^>]*>(<w:pPr>[\s\S]*?<\/w:pPr>)/)?.[1] ?? "";
  const existing = paraXml.slice(openEnd + pPr.length, paraXml.length - "</w:p>".length);
  const next = `${paraXml.slice(0, openEnd)}${pPr}${append ? existing : ""}${runsXml}</w:p>`;
  return xml.slice(0, range.start) + next + xml.slice(range.end);
}

// Chèn khối XML ngay trước <w:sectPr> cuối thân tài liệu (cuối trang cuối)
export function appendBeforeFinalSectPr(xml, fragment) {
  const at = xml.lastIndexOf("<w:sectPr");
  return at < 0 || !fragment ? xml : xml.slice(0, at) + fragment + xml.slice(at);
}
