// Đoạn văn Word (w:p) -> Block { type: "p", paraId, style, inlines }.

import { attr, child, unwrap, val } from "./docx-xml.js";
import { TWIP_TO_PX, fontFamilyCss, fontSizePx, mergeRunProps, round, runCss } from "./docx-run-style.js";
import { mergeParaProps, paraCss } from "./docx-para-style.js";
import { buildDrawing } from "./docx-drawing.js";

const DEFAULT_TAB = 720;
const SPECIAL_TEXT = { "w:noBreakHyphen": "\u2011", "w:softHyphen": "\u00ad" };

// Chỉ mở liên kết web thường; mọi giao thức khác (javascript:, file:...) đều bỏ
export function safeHref(url) {
  return /^https?:\/\//i.test(url ?? "") ? url : null;
}

// Độ rộng tab đầu dòng tính được theo mốc tab; tab giữa dòng phải đo chữ nên dùng nửa bước mặc định
function tabWidth(para, isLeading) {
  if (!isLeading) return round((DEFAULT_TAB / 2) * TWIP_TO_PX);
  const start = (para.left ?? 0) + (para.textIndent ?? 0);
  const stop = para.tabs?.find((pos) => pos > start) ?? (Math.floor(start / DEFAULT_TAB) + 1) * DEFAULT_TAB;
  return round((stop - start) * TWIP_TO_PX);
}

function addRun(run, state, href) {
  const { ctx, para, inlines } = state;
  const rPr = child(run, "w:rPr");
  const props = mergeRunProps(ctx.env.characterStyle(val(rPr, "w:rStyle"), state.run), rPr);
  if (props.hidden) return;
  let style = null;
  const addText = (text) => {
    if (!text) return;
    style ??= runCss(props);
    if (!props.vertAlign || props.vertAlign === "baseline") state.sizes.push(fontSizePx(props));
    inlines.push(href ? { type: "text", text, style, href } : { type: "text", text, style });
  };
  for (const item of unwrap(run)) {
    if (item.name === "w:t") addText(item.text);
    else if (SPECIAL_TEXT[item.name]) addText(SPECIAL_TEXT[item.name]);
    else if (item.name === "w:tab") inlines.push({ type: "tab", width: tabWidth(para, inlines.length === 0) });
    else if (item.name === "w:cr") inlines.push({ type: "br" });
    // Tờ giấy trên màn hình liền một mạch nên bỏ ngắt trang/cột
    else if (item.name === "w:br" && !["page", "column"].includes(attr(item, "w:type"))) inlines.push({ type: "br" });
    else if (item.name === "w:drawing") {
      const drawing = buildDrawing(item, ctx, state.left);
      if (drawing) inlines.push(drawing);
    }
  }
}

function addRuns(parent, state, href) {
  for (const item of unwrap(parent)) {
    if (item.name === "w:r") addRun(item, state, href);
    else if (item.name === "w:hyperlink") addRuns(item, state, safeHref(ctxLink(state.ctx, item)) ?? href);
    else if (item.name === "w:fldSimple") addRuns(item, state, href);
  }
}

function ctxLink(ctx, hyperlink) {
  return ctx.links?.[attr(hyperlink, "r:id")];
}

// Ký hiệu đánh số hiện thành chữ; isMarker để phần sửa nháp biết đây không phải chữ trong w:t
function addNumberLabel(state, label) {
  const style = runCss(mergeRunProps(state.run, child(label.node, "w:rPr")));
  const hanging = -Math.min(0, state.para.textIndent ?? 0) * TWIP_TO_PX;
  state.inlines.push({
    type: "text",
    text: hanging ? label.text : `${label.text} `,
    style: hanging ? { ...style, display: "inline-block", minWidth: `${round(hanging)}px`, textIndent: 0 } : style,
    isMarker: true,
  });
}

export function buildParagraph(node, ctx) {
  const pPr = child(node, "w:pPr");
  const base = ctx.env.paragraphStyle(val(pPr, "w:pStyle"));
  let para = mergeParaProps(base.para, pPr);
  const label = para.numId && para.numId !== "0" ? ctx.nextLabel(para.numId, para.level ?? 0) : null;
  // Thụt lề của numbering nằm giữa style và định dạng trực tiếp của đoạn
  if (label) para = mergeParaProps(mergeParaProps(base.para, child(label.node, "w:pPr")), pPr);

  const style = paraCss(para, { left: -ctx.overflowLeft, right: -ctx.overflowRight });
  const state = { ctx, para, run: base.run, inlines: [], sizes: [], left: parseFloat(style.marginLeft ?? "0") };
  if (label?.text) addNumberLabel(state, label);
  addRuns(node, state, null);

  // Cỡ chữ của thẻ p quyết định chiều cao dòng tối thiểu: có chữ thì lấy cỡ nhỏ nhất, đoạn trống lấy cỡ dấu đoạn
  const mark = mergeRunProps(base.run, child(pPr, "w:rPr"));
  style.fontFamily = fontFamilyCss(mark);
  style.fontSize = `${state.sizes.length ? Math.min(...state.sizes) : fontSizePx(mark)}px`;
  if (!state.sizes.length) style.minHeight = typeof style.lineHeight === "number" ? `${style.lineHeight}em` : style.lineHeight;
  if (state.inlines.some((item) => item.anchor)) style.position = "relative";
  return {
    block: { type: "p", paraId: attr(node, "w14:paraId"), style, inlines: state.inlines },
    contextualId: para.contextual ? base.id : null,
    styleId: base.id,
  };
}
