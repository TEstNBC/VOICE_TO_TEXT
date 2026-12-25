// Đọc định dạng đoạn (w:pPr) của Word và đổi sang style CSS camelCase cho React.

import { attr, child, numAttr, val } from "./docx-xml.js";
import { PT_TO_PX, SINGLE_LINE, TWIP_TO_PX, hexColor, round, shadeColor } from "./docx-run-style.js";

const ALIGN = { both: "justify", distribute: "justify", center: "center", right: "right", end: "right", left: "left", start: "left" };
const BORDER_STYLES = { double: "double", dotted: "dotted", dashed: "dashed", dashSmallGap: "dashed", dotDash: "dashed" };
// "Tự động" của Word (beforeAutospacing) tương đương 14pt
const AUTO_SPACING = 280;
const SIDES = ["top", "right", "bottom", "left"];

// Viền Word tính theo 1/8 pt; dưới 1px vẫn vẽ 1px để không mất nét khi thu nhỏ
export function readBorder(node) {
  const kind = attr(node, "w:val");
  if (!node || !kind) return undefined;
  if (kind === "nil" || kind === "none") return null;
  const width = Math.max(1, round(((numAttr(node, "w:sz") ?? 4) / 8) * PT_TO_PX));
  return { width, space: (numAttr(node, "w:space") ?? 0) * PT_TO_PX, css: `${width}px ${BORDER_STYLES[kind] ?? "solid"} ${hexColor(attr(node, "w:color")) ?? "#000000"}` };
}

function isOn(node, name) {
  return ["1", "true", "on"].includes(attr(node, name));
}

export function mergeParaProps(base, pPr) {
  if (!pPr) return base;
  const next = { ...base };
  const set = (key, value) => {
    if (value !== undefined && value !== null) next[key] = value;
  };
  const ind = child(pPr, "w:ind");
  set("left", numAttr(ind, "w:left") ?? numAttr(ind, "w:start"));
  set("right", numAttr(ind, "w:right") ?? numAttr(ind, "w:end"));
  const hanging = numAttr(ind, "w:hanging");
  const firstLine = numAttr(ind, "w:firstLine");
  if (hanging !== null) next.textIndent = -hanging;
  else set("textIndent", firstLine);

  const spacing = child(pPr, "w:spacing");
  set("before", isOn(spacing, "w:beforeAutospacing") ? AUTO_SPACING : numAttr(spacing, "w:before"));
  set("after", isOn(spacing, "w:afterAutospacing") ? AUTO_SPACING : numAttr(spacing, "w:after"));
  const line = numAttr(spacing, "w:line");
  if (line !== null) {
    next.line = line;
    next.lineRule = attr(spacing, "w:lineRule") ?? "auto";
  }

  const contextual = child(pPr, "w:contextualSpacing");
  if (contextual) next.contextual = !["0", "false"].includes(attr(contextual, "w:val"));
  set("align", ALIGN[val(pPr, "w:jc")]);
  if (child(pPr, "w:shd")) next.shade = shadeColor(pPr);
  const borders = child(pPr, "w:pBdr");
  if (borders) next.borders = Object.fromEntries(SIDES.map((side) => [side, readBorder(child(borders, `w:${side}`))]));
  const numPr = child(pPr, "w:numPr");
  if (numPr) {
    set("numId", val(numPr, "w:numId"));
    set("level", numAttr(child(numPr, "w:ilvl"), "w:val"));
  }
  const stops = child(pPr, "w:tabs")?.children.filter((stop) => attr(stop, "w:val") !== "clear").map((stop) => numAttr(stop, "w:pos"));
  if (stops) next.tabs = [...(base.tabs ?? []), ...stops].sort((a, b) => a - b);
  return next;
}

function lineHeight(props) {
  if (!props.line) return SINGLE_LINE;
  if (props.lineRule === "exact" || props.lineRule === "atLeast") return `${round(props.line * TWIP_TO_PX)}px`;
  return round((props.line / 240) * SINGLE_LINE);
}

// limits: thụt lề nhỏ nhất cho phép (px) để chữ không ra khỏi mép tờ giấy hoặc mép ô bảng
export function paraCss(props, limits) {
  // Ghi đủ bốn lề riêng, không trộn "margin" với "marginLeft": React cảnh báo khi khung đổi thụt lề lúc gõ
  const css = { marginTop: 0, marginRight: 0, marginBottom: 0, marginLeft: 0, lineHeight: lineHeight(props), whiteSpace: "pre-wrap", overflowWrap: "break-word" };
  let left = (props.left ?? 0) * TWIP_TO_PX;
  let right = (props.right ?? 0) * TWIP_TO_PX;
  const padding = { top: (props.before ?? 0) * TWIP_TO_PX, bottom: (props.after ?? 0) * TWIP_TO_PX, left: 0, right: 0 };

  for (const side of SIDES) {
    const border = props.borders?.[side];
    if (!border) continue;
    css[`border${side[0].toUpperCase()}${side.slice(1)}`] = border.css;
    padding[side] += border.space;
    // Word vẽ viền ra phía ngoài lề chữ, chữ vẫn đứng đúng vị trí thụt lề
    if (side === "left") left -= border.space + border.width;
    if (side === "right") right -= border.space + border.width;
  }
  left = round(Math.max(limits.left, left));
  right = round(Math.max(limits.right, right));
  if (left) css.marginLeft = `${left}px`;
  if (right) css.marginRight = `${right}px`;
  for (const side of SIDES) {
    if (padding[side]) css[`padding${side[0].toUpperCase()}${side.slice(1)}`] = `${round(padding[side])}px`;
  }
  if (props.textIndent) css.textIndent = `${round(props.textIndent * TWIP_TO_PX)}px`;
  if (props.align) css.textAlign = props.align;
  if (props.shade) css.backgroundColor = props.shade;
  return css;
}
