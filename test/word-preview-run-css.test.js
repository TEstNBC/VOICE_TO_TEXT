import test from "node:test";
import assert from "node:assert/strict";
import { parseXml } from "../lib/word-preview/docx-xml.js";
import { mergeRunProps, runCss } from "../lib/word-preview/docx-run-style.js";

// Dựng nút XML mẫu từ chuỗi WordprocessingML giả để truyền cho các hàm đọc rPr
const rPrNode = (inner) => parseXml(`<w:rPr>${inner}</w:rPr>`).children[0];

test("runCss trả về đối tượng style React đúng cho định dạng chữ, gạch chân, màu và nền", () => {
  // Lưu ý: runCss trả về object style camelCase cho React chứ không ghép chuỗi CSS thô
  assert.deepEqual(runCss({}), {
    fontFamily: '"Times New Roman", Times, serif',
    fontSize: "13.33px",
  });

  assert.deepEqual(
    runCss({
      font: "Be Vietnam Pro",
      size: 24,
      bold: true,
      italic: true,
      underline: "wave",
      strike: true,
      color: "112233",
      highlight: "darkYellow",
      shade: "#ffee00",
      caps: true,
      smallCaps: true,
    }),
    {
      fontFamily: '"Be Vietnam Pro", "Times New Roman", serif',
      fontSize: "16px",
      fontWeight: 700,
      fontStyle: "italic",
      textDecoration: "underline line-through wavy",
      color: "#112233",
      backgroundColor: "#808000",
      textTransform: "uppercase",
      fontVariant: "small-caps",
    },
  );

  // Kiểm tra các kiểu gạch chân còn lại và trường hợp underline="none"
  assert.equal(runCss({ underline: "single" }).textDecoration, "underline");
  assert.equal(runCss({ underline: "double" }).textDecoration, "underline double");
  assert.equal(runCss({ underline: "dotted" }).textDecoration, "underline dotted");
  assert.equal(runCss({ underline: "dash" }).textDecoration, "underline dashed");
  assert.equal(runCss({ underline: "none" }).textDecoration, undefined);
  assert.equal(runCss({ strike: true }).textDecoration, "line-through");

  // Kiểm tra bảng màu highlight, highlight không nằm trong bảng, và fallback sang shade
  assert.equal(runCss({ highlight: "lightGray" }).backgroundColor, "#c0c0c0");
  assert.equal(runCss({ highlight: "darkGray" }).backgroundColor, "#808080");
  assert.equal(runCss({ highlight: "green" }).backgroundColor, "#00ff00");
  assert.equal(runCss({ highlight: "darkGreen" }).backgroundColor, "#008000");
  assert.equal(runCss({ highlight: "Cyan" }).backgroundColor, "cyan");
  assert.equal(runCss({ highlight: "none", shade: "#abcdef" }).backgroundColor, "#abcdef");
  assert.equal(runCss({ color: "auto" }).color, undefined);
});

test("runCss xử lý chỉ số trên/dưới và lọc ký tự lạ của tên font khi đi qua mergeRunProps", () => {
  const sup = runCss({ size: 24, vertAlign: "superscript" });
  assert.equal(sup.verticalAlign, "super");
  assert.equal(sup.fontSize, "10.4px");
  assert.equal(sup.lineHeight, 0);

  const sub = runCss({ size: 24, vertAlign: "subscript" });
  assert.equal(sub.verticalAlign, "sub");
  assert.equal(sub.fontSize, "10.4px");
  assert.equal(sub.lineHeight, 0);

  const baseLine = runCss({ size: 24, vertAlign: "baseline" });
  assert.equal(baseLine.verticalAlign, undefined);
  assert.equal(baseLine.fontSize, "16px");
  assert.equal(baseLine.lineHeight, undefined);

  const safeProps = mergeRunProps({}, rPrNode(`<w:rFonts w:ascii="Arial';\\&quot;"/>`));
  assert.equal(runCss(safeProps).fontFamily, '"Arial", "Times New Roman", serif');
});

test("runCss ghép gạch chân với gạch ngang và chỉ gạch ngang khi không gạch chân", () => {
  assert.equal(runCss({ underline: "single", strike: true }).textDecoration, "underline line-through");
  assert.equal(runCss({ underline: "none", strike: true }).textDecoration, "line-through");
});
