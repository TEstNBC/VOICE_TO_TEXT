// Ảnh và khung chữ của Word (w:drawing) -> inline "image" / "textbox".
// Đơn vị gốc là EMU: 9525 EMU = 1px (96dpi).

import { at, attr, child, findDeep, numAttr } from "./docx-xml.js";
import { hexColor, round } from "./docx-run-style.js";

const EMU_TO_PX = 1 / 9525;
const emu = (value) => round((value ?? 0) * EMU_TO_PX);

function offsetOf(position) {
  return emu(parseFloat(child(position, "wp:posOffset")?.text ?? "0") || 0);
}

// Vị trí ảnh neo, tính từ mép trái vùng chữ của đoạn chứa nó (đoạn có position: relative)
function anchorOf(node, width, ctx, paraLeft) {
  if (node.name !== "wp:anchor") return null;
  const horizontal = child(node, "wp:positionH");
  const fromPage = attr(horizontal, "relativeFrom") === "page" && !ctx.inCell;
  let left = offsetOf(horizontal) - (fromPage ? ctx.pageLeft : 0);
  const align = child(horizontal, "wp:align")?.text;
  if (align === "center") left = (ctx.width - width) / 2;
  if (align === "right") left = ctx.width - width;
  // Không cho hình ra khỏi mép giấy
  left = Math.max(-ctx.overflowLeft, Math.min(left, ctx.width + ctx.overflowRight - width));
  return { left: round(left - paraLeft), top: offsetOf(child(node, "wp:positionV")) };
}

// Ảnh bị cắt mép trong Word (a:srcRect, phần nghìn của %): object-view-box cho đúng phần được giữ lại
function cropStyle(node) {
  const rect = findDeep(node, "a:srcRect");
  const sides = ["t", "r", "b", "l"].map((side) => Math.max(0, (numAttr(rect, side) ?? 0) / 1000));
  return sides.some(Boolean) ? { objectViewBox: `inset(${sides.map((side) => `${round(side)}%`).join(" ")})` } : {};
}

function boxStyle(shape) {
  const css = { boxSizing: "border-box", overflow: "hidden" };
  const fill = hexColor(attr(at(shape, "a:solidFill", "a:srgbClr"), "val"));
  if (fill) css.backgroundColor = fill;
  const line = child(shape, "a:ln");
  if (line && !child(line, "a:noFill")) {
    const color = hexColor(attr(at(line, "a:solidFill", "a:srgbClr"), "val")) ?? "#000000";
    css.border = `${Math.max(1, emu(numAttr(line, "w") ?? 9525))}px solid ${color}`;
  }
  const shadow = at(shape, "a:effectLst", "a:outerShdw");
  const shadowColor = hexColor(attr(child(shadow, "a:srgbClr"), "val"));
  if (shadowColor) {
    const angle = ((numAttr(shadow, "dir") ?? 0) / 60000) * (Math.PI / 180);
    const distance = emu(numAttr(shadow, "dist"));
    const alpha = Math.round(((numAttr(at(shadow, "a:srgbClr", "a:alpha"), "val") ?? 100000) / 100000) * 255);
    css.boxShadow = `${round(Math.cos(angle) * distance)}px ${round(Math.sin(angle) * distance)}px 0 ${shadowColor}${alpha.toString(16).padStart(2, "0")}`;
  }
  return css;
}

// paraLeft: thụt lề trái (px) của đoạn chứa hình
export function buildDrawing(drawing, ctx, paraLeft) {
  const node = drawing.children[0];
  const extent = child(node, "wp:extent");
  if (!extent) return null;
  let width = emu(numAttr(extent, "cx"));
  let height = emu(numAttr(extent, "cy"));
  const limit = ctx.width + (node.name === "wp:anchor" ? ctx.overflowLeft + ctx.overflowRight : 0);
  if (width > limit) {
    height = round((height * limit) / width);
    width = round(limit);
  }
  const anchor = anchorOf(node, width, ctx, paraLeft);

  const relId = attr(findDeep(node, "a:blip"), "r:embed");
  if (relId) return { type: "image", relId, width, height, anchor, style: cropStyle(node) };

  const content = findDeep(node, "w:txbxContent");
  if (!content) return null;
  const body = findDeep(node, "wps:bodyPr");
  const inset = (name, fallback) => emu(numAttr(body, name) ?? fallback);
  const [top, right, bottom, left] = [inset("tIns", 45720), inset("rIns", 91440), inset("bIns", 45720), inset("lIns", 91440)];
  const style = { ...boxStyle(findDeep(node, "wps:spPr")), padding: `${top}px ${right}px ${bottom}px ${left}px` };
  const inner = { ...ctx, inCell: true, width: Math.max(0, width - left - right), overflowLeft: 0, overflowRight: 0 };
  return { type: "textbox", width, height, anchor, style, blocks: ctx.buildBlocks(content, inner) };
}
