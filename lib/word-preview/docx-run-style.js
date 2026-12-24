// Đọc định dạng chữ (w:rPr) của Word và đổi sang style CSS camelCase cho React.

import { attr, child, numAttr, val } from "./docx-xml.js";

export const TWIP_TO_PX = 1 / 15;
export const PT_TO_PX = 96 / 72;
// Giãn dòng đơn của Times New Roman trong Word
export const SINGLE_LINE = 1.15;
const DEFAULT_HALF_POINTS = 20;
const HIGHLIGHTS = { darkYellow: "#808000", lightGray: "#c0c0c0", darkGray: "#808080", green: "#00ff00", darkGreen: "#008000" };
const OFF_VALUES = new Set(["0", "false", "off", "none"]);

export const round = (value) => Math.round(value * 100) / 100;

export function hexColor(value) {
  return /^[\da-f]{6}$/i.test(value ?? "") ? `#${value}` : null;
}

export function shadeColor(props) {
  return hexColor(attr(child(props, "w:shd"), "w:fill"));
}

function toggle(rPr, name) {
  const node = child(rPr, name);
  return node ? !OFF_VALUES.has(attr(node, "w:val")) : undefined;
}

// Font bộ mã cũ (.VnTime, VNI-Times) không hiển thị được chữ Unicode: thay bằng Times New Roman như Word trên máy không có font
function fontOf(rPr) {
  const fonts = child(rPr, "w:rFonts");
  const name = attr(fonts, "w:ascii") ?? attr(fonts, "w:hAnsi");
  if (!name) return undefined;
  return /^(\.vn|vni)/i.test(name) ? "Times New Roman" : name.replace(/["';\\]/g, "");
}

// Chỉ ghi đè thuộc tính thực sự có trong rPr để kế thừa từ style cha
export function mergeRunProps(base, rPr) {
  if (!rPr) return base;
  const next = { ...base };
  const set = (key, value) => {
    if (value !== undefined && value !== null) next[key] = value;
  };
  set("font", fontOf(rPr));
  set("bold", toggle(rPr, "w:b"));
  set("italic", toggle(rPr, "w:i"));
  set("strike", toggle(rPr, "w:strike") ?? toggle(rPr, "w:dstrike"));
  set("caps", toggle(rPr, "w:caps"));
  set("smallCaps", toggle(rPr, "w:smallCaps"));
  set("hidden", toggle(rPr, "w:vanish"));
  set("underline", val(rPr, "w:u"));
  set("color", val(rPr, "w:color"));
  set("size", numAttr(child(rPr, "w:sz"), "w:val"));
  set("highlight", val(rPr, "w:highlight"));
  set("vertAlign", val(rPr, "w:vertAlign"));
  if (child(rPr, "w:shd")) next.shade = shadeColor(rPr);
  return next;
}

export function fontSizePx(props) {
  return round(((props.size ?? DEFAULT_HALF_POINTS) / 2) * PT_TO_PX);
}

export function fontFamilyCss(props) {
  const font = props.font ?? "Times New Roman";
  return font === "Times New Roman" ? '"Times New Roman", Times, serif' : `"${font}", "Times New Roman", serif`;
}

const UNDERLINES = { double: "double", dotted: "dotted", wave: "wavy", dash: "dashed" };

function decoration(props) {
  const lines = [];
  if (props.underline && props.underline !== "none") lines.push("underline");
  if (props.strike) lines.push("line-through");
  if (!lines.length) return null;
  const kind = lines[0] === "underline" ? UNDERLINES[props.underline] : null;
  return lines.join(" ") + (kind ? ` ${kind}` : "");
}

export function runCss(props) {
  const css = { fontFamily: fontFamilyCss(props), fontSize: `${fontSizePx(props)}px` };
  if (props.bold) css.fontWeight = 700;
  if (props.italic) css.fontStyle = "italic";
  const line = decoration(props);
  if (line) css.textDecoration = line;
  const color = hexColor(props.color);
  if (color) css.color = color;
  const highlight = props.highlight && props.highlight !== "none" ? props.highlight : null;
  const background = highlight ? HIGHLIGHTS[highlight] ?? highlight.toLowerCase() : props.shade;
  if (background) css.backgroundColor = background;
  if (props.caps) css.textTransform = "uppercase";
  if (props.smallCaps) css.fontVariant = "small-caps";
  // Chỉ số trên/dưới nhỏ lại và không đẩy cao dòng, giống Word
  if (props.vertAlign === "superscript" || props.vertAlign === "subscript") {
    css.verticalAlign = props.vertAlign === "superscript" ? "super" : "sub";
    css.fontSize = `${round(fontSizePx(props) * 0.65)}px`;
    css.lineHeight = 0;
  }
  return css;
}
