// Bảng style và numbering của mẫu Word: docDefaults, kế thừa basedOn, đánh số đoạn.
// styles.xml và numbering.xml không đổi khi bác sĩ sửa nháp nên chỉ đọc một lần rồi giữ lại.

import { at, attr, child, numAttr, parseXml, val } from "./docx-xml.js";
import { mergeRunProps } from "./docx-run-style.js";
import { mergeParaProps } from "./docx-para-style.js";

// Ký hiệu đầu dòng của Wingdings/Symbol nằm ở vùng mã riêng, trình duyệt không vẽ được
const BULLETS = { "\uf0b7": "•", "\uf0a7": "▪", "\uf0fc": "✓", "\uf0d8": "➢", "\uf0a8": "◻", "\uf06f": "□" };

function loadStyles(stylesXml) {
  const root = child(parseXml(stylesXml), "w:styles");
  const nodes = new Map();
  let defaultParagraph = null;
  let defaultTable = null;
  for (const node of root?.children ?? []) {
    if (node.name !== "w:style") continue;
    const id = attr(node, "w:styleId");
    nodes.set(id, node);
    if (attr(node, "w:default") !== "1") continue;
    if (attr(node, "w:type") === "paragraph") defaultParagraph = id;
    if (attr(node, "w:type") === "table") defaultTable = id;
  }
  const defaults = child(root, "w:docDefaults");
  return {
    nodes,
    defaultParagraph,
    defaultTable,
    run: mergeRunProps({}, at(defaults, "w:rPrDefault", "w:rPr")),
    para: mergeParaProps({}, at(defaults, "w:pPrDefault", "w:pPr")),
  };
}

function loadNumbering(numberingXml) {
  const root = numberingXml ? child(parseXml(numberingXml), "w:numbering") : null;
  const abstracts = new Map();
  const nums = new Map();
  for (const node of root?.children ?? []) {
    if (node.name === "w:abstractNum") {
      const levels = new Map(node.children.filter((item) => item.name === "w:lvl").map((item) => [numAttr(item, "w:ilvl"), item]));
      abstracts.set(attr(node, "w:abstractNumId"), levels);
    } else if (node.name === "w:num") {
      const overrides = new Map(node.children.filter((item) => item.name === "w:lvlOverride")
        .map((item) => [numAttr(item, "w:ilvl"), { start: numAttr(child(item, "w:startOverride"), "w:val"), level: child(item, "w:lvl") }]));
      nums.set(attr(node, "w:numId"), { abstractId: val(node, "w:abstractNumId"), overrides });
    }
  }
  return { abstracts, nums };
}

// Đi từ style gốc tới style con; seen chặn vòng lặp basedOn
function styleChain(styles, id, seen = new Set()) {
  const node = styles.nodes.get(id);
  if (!node || seen.has(id)) return [];
  seen.add(id);
  return [...styleChain(styles, val(node, "w:basedOn"), seen), node];
}

function createEnv(stylesXml, numberingXml) {
  const styles = loadStyles(stylesXml);
  const paraCache = new Map();
  return {
    numbering: loadNumbering(numberingXml),
    // Định dạng nền của một đoạn theo pStyle (hoặc Normal)
    paragraphStyle(id) {
      const key = styles.nodes.has(id) ? id : styles.defaultParagraph;
      if (!paraCache.has(key)) {
        const chain = styleChain(styles, key);
        paraCache.set(key, {
          id: key,
          run: chain.reduce((props, node) => mergeRunProps(props, child(node, "w:rPr")), styles.run),
          para: chain.reduce((props, node) => mergeParaProps(props, child(node, "w:pPr")), styles.para),
        });
      }
      return paraCache.get(key);
    },
    characterStyle(id, base) {
      return id ? styleChain(styles, id).reduce((props, node) => mergeRunProps(props, child(node, "w:rPr")), base) : base;
    },
    // Các w:tblPr từ style bảng, gốc trước con sau
    tableStyle(id) {
      return styleChain(styles, styles.nodes.has(id) ? id : styles.defaultTable).map((node) => child(node, "w:tblPr")).filter(Boolean);
    },
  };
}

let cached = null;

export function getStyleEnv(stylesXml, numberingXml) {
  if (!cached || cached.stylesXml !== stylesXml || cached.numberingXml !== numberingXml) {
    cached = { stylesXml, numberingXml, env: createEnv(stylesXml, numberingXml) };
  }
  return cached.env;
}

function toRoman(value) {
  const parts = [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]];
  let rest = value;
  return parts.map(([size, text]) => {
    const count = Math.floor(rest / size);
    rest -= count * size;
    return text.repeat(count);
  }).join("");
}

function formatNumber(value, format) {
  if (format === "none") return "";
  if (format === "decimalZero") return String(value).padStart(2, "0");
  const letters = value > 0 ? String.fromCharCode(97 + ((value - 1) % 26)).repeat(Math.ceil(value / 26)) : "";
  const text = { lowerLetter: letters, upperLetter: letters.toUpperCase(), lowerRoman: toRoman(value), upperRoman: toRoman(value).toUpperCase() }[format];
  return text ?? String(value);
}

// Bộ đếm mới cho mỗi lần dựng tờ giấy; trả về { text, node } của ký hiệu đầu dòng, null nếu đoạn không đánh số
export function createNumberCounter({ abstracts, nums }) {
  const counts = new Map();
  const started = new Set();
  return function nextLabel(numId, level = 0) {
    const num = nums.get(numId);
    const levels = num && abstracts.get(num.abstractId);
    const levelOf = (index) => num.overrides.get(index)?.level ?? levels.get(index);
    if (!levels || !levelOf(level)) return null;
    if (!counts.has(num.abstractId)) counts.set(num.abstractId, []);
    const count = counts.get(num.abstractId);
    const startOf = (index) => num.overrides.get(index)?.start ?? numAttr(child(levelOf(index), "w:start"), "w:val") ?? 1;
    const startKey = `${numId}:${level}`;
    const restarts = !started.has(startKey) && num.overrides.get(level)?.start != null;
    started.add(startKey);
    count[level] = restarts || count[level] === undefined ? startOf(level) : count[level] + 1;
    count.length = level + 1;

    const node = levelOf(level);
    const pattern = val(node, "w:lvlText") ?? "";
    const text = val(node, "w:numFmt") === "bullet"
      ? [...pattern].map((sign) => BULLETS[sign] ?? (/[\ue000-\uf8ff\ufffd]/.test(sign) ? "•" : sign)).join("")
      : pattern.replace(/%(\d)/g, (_, digit) => formatNumber(count[digit - 1] ?? startOf(digit - 1), val(levelOf(digit - 1), "w:numFmt")));
    return { text, node };
  };
}
