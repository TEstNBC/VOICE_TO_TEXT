import test from "node:test";
import assert from "node:assert/strict";
import { parseXml } from "../lib/word-preview/docx-xml.js";
import {
  TWIP_TO_PX,
  PT_TO_PX,
  SINGLE_LINE,
  round,
  hexColor,
  shadeColor,
  mergeRunProps,
  fontSizePx,
  fontFamilyCss,
} from "../lib/word-preview/docx-run-style.js";

// Dựng nút XML mẫu từ chuỗi WordprocessingML giả để truyền cho các hàm đọc rPr
const rPrNode = (inner) => parseXml(`<w:rPr>${inner}</w:rPr>`).children[0];

test("hằng số quy đổi đơn vị và giãn dòng mặc định giữ đúng giá trị", () => {
  assert.equal(TWIP_TO_PX, 1 / 15);
  assert.equal(PT_TO_PX, 96 / 72);
  assert.equal(SINGLE_LINE, 1.15);
});

test("round làm tròn đến 2 chữ số thập phân", () => {
  assert.equal(round(1.234), 1.23);
  assert.equal(round(1.236), 1.24);
  assert.equal(round(5), 5);
  assert.equal(round(0), 0);
  assert.equal(round(-1.236), -1.24);
});

test("hexColor chấp nhận đúng 6 ký tự hex và trả null cho giá trị không hợp lệ", () => {
  assert.equal(hexColor("1a2b3c"), "#1a2b3c");
  assert.equal(hexColor("FF00AA"), "#FF00AA");
  assert.equal(hexColor("00aB9f"), "#00aB9f");

  for (const invalid of ["auto", "", null, undefined, "fff", "12345", "1234567", "#ff0000", "12345g", " ff0000 "]) {
    assert.equal(hexColor(invalid), null, `kỳ vọng null cho ${String(invalid)}`);
  }
});

test("shadeColor đọc màu nền w:shd/@w:fill hợp lệ và trả null khi thiếu hoặc auto", () => {
  assert.equal(shadeColor(rPrNode('<w:shd w:fill="FFEE00"/>')), "#FFEE00");
  assert.equal(shadeColor(rPrNode('<w:shd w:fill="auto"/>')), null);
  assert.equal(shadeColor(rPrNode("<w:shd/>")), null);
  assert.equal(shadeColor(rPrNode("")), null);
  assert.equal(shadeColor(null), null);
});

test("mergeRunProps trả nguyên base khi rPr rỗng/null và kế thừa thuộc tính nền", () => {
  const base = { font: "Arial", bold: true, color: "112233", size: 24, shade: "#eeeeee" };
  assert.equal(mergeRunProps(base, null), base);
  assert.equal(mergeRunProps(base, undefined), base);

  const merged = mergeRunProps(base, rPrNode('<w:i/><w:color w:val="AA0000"/>'));
  assert.notEqual(merged, base);
  assert.deepEqual(merged, { ...base, italic: true, color: "AA0000" });
  assert.equal(base.italic, undefined);
});

test("mergeRunProps bật/tắt cờ kiểu chữ theo OFF_VALUES và ưu tiên w:strike hơn w:dstrike", () => {
  const base = { bold: true, italic: true, caps: true, smallCaps: true, hidden: true, strike: true };
  const turnedOff = mergeRunProps(
    base,
    rPrNode(
      '<w:b w:val="0"/><w:i w:val="false"/><w:caps w:val="off"/><w:smallCaps w:val="none"/><w:vanish w:val="0"/><w:strike w:val="0"/><w:dstrike/>',
    ),
  );
  assert.deepEqual(turnedOff, {
    bold: false,
    italic: false,
    caps: false,
    smallCaps: false,
    hidden: false,
    strike: false,
  });

  const turnedOn = mergeRunProps(
    {},
    rPrNode('<w:b/><w:i w:val="1"/><w:dstrike/><w:caps w:val="true"/><w:smallCaps/><w:vanish/>'),
  );
  assert.deepEqual(turnedOn, {
    bold: true,
    italic: true,
    strike: true,
    caps: true,
    smallCaps: true,
    hidden: true,
  });
});

test("mergeRunProps chuẩn hóa font bộ mã cũ, lọc ký tự lạ, đọc cỡ chữ/gạch chân/nền", () => {
  const legacyVn = mergeRunProps({}, rPrNode('<w:rFonts w:ascii=".VnTime"/>'));
  assert.equal(legacyVn.font, "Times New Roman");

  const legacyVni = mergeRunProps({}, rPrNode('<w:rFonts w:hAnsi="VNI-Times"/>'));
  assert.equal(legacyVni.font, "Times New Roman");

  // Ưu tiên w:ascii hơn w:hAnsi và loại bỏ các ký tự ", ', ;, \
  const sanitized = mergeRunProps(
    { font: "Base", size: 22, shade: "#cccccc" },
    rPrNode(
      `<w:rFonts w:ascii="Be &quot;Vietnam';\\ Pro" w:hAnsi="Ignored"/><w:u w:val="wave"/><w:sz w:val="26"/><w:highlight w:val="yellow"/><w:vertAlign w:val="superscript"/><w:shd w:fill="auto"/>`,
    ),
  );
  assert.equal(sanitized.font, "Be Vietnam Pro");
  assert.equal(sanitized.underline, "wave");
  assert.equal(sanitized.size, 26);
  assert.equal(sanitized.highlight, "yellow");
  assert.equal(sanitized.vertAlign, "superscript");
  // Có thẻ w:shd nhưng fill="auto" sẽ ghi đè shade nền về null
  assert.equal(sanitized.shade, null);

  // w:sz không phải số hoặc w:rFonts rỗng thì giữ nguyên giá trị từ base
  const kept = mergeRunProps({ font: "Calibri", size: 24 }, rPrNode('<w:rFonts/><w:sz w:val="abc"/>'));
  assert.equal(kept.font, "Calibri");
  assert.equal(kept.size, 24);
});

test("fontSizePx quy đổi half-point sang px và dùng mặc định 20 half-point khi thiếu", () => {
  assert.equal(fontSizePx({}), 13.33);
  assert.equal(fontSizePx({ size: null }), 13.33);
  assert.equal(fontSizePx({ size: 24 }), 16);
  assert.equal(fontSizePx({ size: 26 }), 17.33);
  assert.equal(fontSizePx({ size: 27 }), 18);
});

test("fontFamilyCss tạo chuỗi font dự phòng chuẩn cho Times New Roman và font có dấu cách", () => {
  assert.equal(fontFamilyCss({}), '"Times New Roman", Times, serif');
  assert.equal(fontFamilyCss({ font: "Times New Roman" }), '"Times New Roman", Times, serif');
  assert.equal(fontFamilyCss({ font: "Be Vietnam Pro" }), '"Be Vietnam Pro", "Times New Roman", serif');
  // Lưu ý: fontFamilyCss không tự lọc ký tự lạ khi gọi trực tiếp; việc lọc chỉ xảy ra trong mergeRunProps (fontOf)
  assert.equal(fontFamilyCss({ font: 'Bad";x' }), '"Bad";x", "Times New Roman", serif');
});
