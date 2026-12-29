// Bộ đọc XML nhỏ cho WordprocessingML, chạy được cả ở trình duyệt lẫn node (không DOMParser, không thư viện).
// Chỉ đủ cho file do Word và fillVietYTemplateXml sinh ra: tiền tố w:, wp:, a:, r:... giữ nguyên như trong mẫu.

const NAMED_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const FALLBACK = "mc:Fallback";

export function decodeEntities(text) {
  if (!text.includes("&")) return text;
  return text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
    if (name) return NAMED_ENTITIES[name] ?? all;
    const code = hex ? parseInt(hex, 16) : Number(dec);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });
}

// Bỏ qua cả nhánh Fallback: đó là bản VML trùng chữ với nhánh Choice và nặng vài chục KB
function skipFallback(xml, from) {
  let depth = 1;
  let pos = from;
  while (depth > 0) {
    const close = xml.indexOf(`</${FALLBACK}>`, pos);
    if (close < 0) throw new Error("XML mẫu Word không hợp lệ: thiếu thẻ đóng Fallback.");
    const open = xml.indexOf(`<${FALLBACK}`, pos);
    depth += open >= 0 && open < close ? 1 : -1;
    pos = (open >= 0 && open < close ? open : close) + FALLBACK.length + 3;
  }
  return pos;
}

// Trả về nút gốc { name, attrs, children, text }; attrs giữ dạng chuỗi thô, chỉ tách khi cần để chạy nhanh
export function parseXml(xml) {
  const root = { name: "#root", attrs: "", children: [], text: "" };
  const stack = [root];
  let node = root;
  let pos = 0;
  while (pos < xml.length) {
    const lt = xml.indexOf("<", pos);
    if (lt < 0) break;
    // Chỉ w:t và vài thẻ lá có chữ; khoảng trắng giữa các thẻ khác được bỏ qua ở bước dựng
    if (lt > pos && node !== root) node.text += xml.slice(pos, lt);
    const next = xml.charCodeAt(lt + 1);
    if (next === 63 || next === 33) {
      const isComment = xml.startsWith("<!--", lt);
      const end = xml.indexOf(isComment ? "-->" : ">", lt);
      if (end < 0) break;
      pos = end + (isComment ? 3 : 1);
      continue;
    }
    const gt = xml.indexOf(">", lt);
    if (gt < 0) throw new Error("XML mẫu Word không hợp lệ: thẻ bị cắt.");
    pos = gt + 1;
    if (next === 47) {
      if (stack.length < 2 || xml.slice(lt + 2, gt).trim() !== node.name) {
        throw new Error("XML mẫu Word không hợp lệ: thẻ đóng không khớp.");
      }
      if (node.text) node.text = decodeEntities(node.text);
      stack.pop();
      node = stack[stack.length - 1];
      continue;
    }
    const selfClosing = xml.charCodeAt(gt - 1) === 47;
    const body = xml.slice(lt + 1, selfClosing ? gt - 1 : gt);
    const space = body.search(/\s/);
    const child = {
      name: space < 0 ? body : body.slice(0, space),
      attrs: space < 0 ? "" : body.slice(space),
      children: [],
      text: "",
    };
    if (child.name === FALLBACK) {
      if (!selfClosing) pos = skipFallback(xml, pos);
      continue;
    }
    node.children.push(child);
    if (!selfClosing) {
      stack.push(child);
      node = child;
    }
  }
  if (stack.length !== 1) throw new Error("XML mẫu Word không hợp lệ: thiếu thẻ đóng.");
  return root;
}

// Tìm đúng giá trị thô của một thuộc tính (nhận cả nháy đơn lẫn nháy kép, bỏ qua thuộc tính thiếu giá trị)
function readRawAttr(attrs, name) {
  let pos = 0;
  while (pos < attrs.length) {
    while (pos < attrs.length && /\s/.test(attrs[pos])) pos += 1;
    if (pos >= attrs.length) break;
    let end = pos;
    while (end < attrs.length && !/[\s=]/.test(attrs[end])) end += 1;
    const key = attrs.slice(pos, end);
    pos = end;
    while (pos < attrs.length && /\s/.test(attrs[pos])) pos += 1;
    if (attrs[pos] !== "=") continue;
    pos += 1;
    while (pos < attrs.length && /\s/.test(attrs[pos])) pos += 1;
    const quote = attrs[pos];
    if (quote !== '"' && quote !== "'") {
      let valueEnd = pos;
      while (valueEnd < attrs.length && !/\s/.test(attrs[valueEnd])) valueEnd += 1;
      if (key === name) return attrs.slice(pos, valueEnd);
      pos = valueEnd;
      continue;
    }
    const close = attrs.indexOf(quote, pos + 1);
    if (close < 0) return null;
    if (key === name) return attrs.slice(pos + 1, close);
    pos = close + 1;
  }
  return null;
}

export function attr(node, name) {
  if (!node) return null;
  const raw = readRawAttr(node.attrs, name);
  return raw === null ? null : decodeEntities(raw);
}

// Đọc thuộc tính số nguyên (twip, half-point, EMU...); không có hoặc không phải số thì null
export function numAttr(node, name) {
  const value = parseFloat(attr(node, name) ?? "");
  return Number.isFinite(value) ? value : null;
}

export function child(node, name) {
  return node?.children.find((item) => item.name === name) ?? null;
}

// Đi theo đường dẫn thẻ con: at(node, "w:tcPr", "w:shd")
export function at(node, ...names) {
  return names.reduce((current, name) => child(current, name), node);
}

export function val(node, name) {
  return attr(child(node, name), "w:val");
}

export function findDeep(node, name) {
  for (const item of node?.children ?? []) {
    const found = item.name === name ? item : findDeep(item, name);
    if (found) return found;
  }
  return null;
}

// Thẻ bọc không có hình dạng riêng: lấy thẳng nội dung bên trong, bỏ phần đã xóa (w:del)
const WRAPPERS = new Set(["w:sdtContent", "w:ins", "w:moveTo", "w:smartTag", "w:customXml", "mc:AlternateContent", "mc:Choice"]);

export function unwrap(node, out = []) {
  for (const item of node?.children ?? []) {
    if (item.name === "w:sdt") unwrap(child(item, "w:sdtContent"), out);
    else if (WRAPPERS.has(item.name)) unwrap(item, out);
    else out.push(item);
  }
  return out;
}
