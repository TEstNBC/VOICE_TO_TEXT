// Công cụ sửa word/document.xml của mẫu gốc theo điểm neo w14:paraId (chuỗi, không cần DOM).
// Mỗi hàm trả về chuỗi XML mới; nếu không tìm thấy neo thì trả nguyên văn (không làm hỏng mẫu).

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

export function insertAfterPara(xml, paraId, fragment) {
  const range = findPara(xml, paraId);
  return range && fragment ? xml.slice(0, range.end) + fragment + xml.slice(range.end) : xml;
}

export function insertBeforePara(xml, paraId, fragment) {
  const range = findPara(xml, paraId);
  return range && fragment ? xml.slice(0, range.start) + fragment + xml.slice(range.start) : xml;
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

// Thay trực tiếp các <w:r> đã định dạng sẵn vào đoạn neo, giữ nguyên <w:pPr> gốc
export function setParaRuns(xml, paraId, runsXml) {
  const range = findPara(xml, paraId);
  if (!range) return xml;
  const paraXml = xml.slice(range.start, range.end);
  const openEnd = paraXml.indexOf(">") + 1;
  const pPr = paraXml.match(/^<w:p [^>]*>(<w:pPr>[\s\S]*?<\/w:pPr>)/)?.[1] ?? "";
  const next = `${paraXml.slice(0, openEnd)}${pPr}${runsXml}</w:p>`;
  return xml.slice(0, range.start) + next + xml.slice(range.end);
}

// Chèn khối XML ngay trước <w:sectPr> cuối thân tài liệu (cuối trang cuối)
export function appendBeforeFinalSectPr(xml, fragment) {
  const at = xml.lastIndexOf("<w:sectPr");
  return at < 0 || !fragment ? xml : xml.slice(0, at) + fragment + xml.slice(at);
}
