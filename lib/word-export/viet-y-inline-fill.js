// Chế độ "final" cho file Word tải về (T126): điền chữ thật trực tiếp vào đúng chỗ trong mẫu gốc Việt Y,
// bỏ khung BẢN NHÁP, bỏ [Nguồn:] và chữ giữ chỗ; giá trị không khớp chỗ trống rơi xuống đoạn dưới để không mất chữ.

import { getParaSize, getParaXml, insertAfterPara, insertBeforePara, replaceParaXml, setParaRuns } from "./ooxml-edit.js";
import { markerRuns, para, run } from "./ooxml-xml.js";

// Chỉ cụm giữ chỗ do code sinh ([trong ngoặc vuông] hoặc "(trống)") mới coi là trống.
// "không có", "—" là dữ liệu thật của bác sĩ; [không rõ], [35,9?] là chữ chưa chắc: đều phải giữ.
const PLACEHOLDER_CORE_RE =
  /^(?:\[\s*(?:trống|chưa\s+có(?:\s+(?:trong\s+nguồn|dữ\s+liệu|thông\s+tin|ý\s+tóm\s+tắt[^\]]*))?|chờ\s+ghi\s+âm|BS\s+(?:điền|xác\s+nhận|đánh\s+dấu)[^\]]*)\s*\]|\(trống\))\.?$/i;
const UNCERTAIN_TEXT_RE = /\?|không\s+rõ/i;
// Đoạn chữ thường: nhánh 1 giữ nguyên cụm [ngoặc vuông] cho markerRuns, nhánh 2 bắt cụm số có dấu "?"
const NUMBER_QUERY_RE = /(\[[^\]\n]*\])|\d+(?:[.,/]\d+)*\s?(?:°C|%)?\?/g;

// Bỏ nhãn [Nguồn: ...] và dấu gạch đầu dòng ở chữ in ra file Word cuối
export const cleanFinalLine = (raw) =>
  String(raw ?? "").replace(/\s*\[Nguồn:[^\]]*\]/gi, "").replace(/^\s*[-*•–—]\s+/, "").replace(/\s+/g, " ").trim();

// Kiểm tra chuỗi chỉ là chỗ trống tự sinh (không có dữ liệu thật)
export function isPlaceholderText(raw) {
  const text = cleanFinalLine(raw);
  return !text || PLACEHOLDER_CORE_RE.test(text);
}

// Dòng có dạng "Nhãn: [BS điền]" / "YBS kết luận: [BS điền]" cũng coi như trống; có chữ bác sĩ thì giữ
export function isBlankLine(line) {
  if (isPlaceholderText(line)) return true;
  const colon = /^YBS\s/i.test(line) ? line.search(/[:=]/) : line.indexOf(":");
  return colon > 0 && isPlaceholderText(line.slice(colon + 1));
}

// Dùng cho Ô BẢNG: ô chưa chắc mà không có ngoặc vuông thì tô vàng cả chữ trong ô
export function finalRuns(text, size = 24) {
  const str = String(text ?? "");
  if (UNCERTAIN_TEXT_RE.test(str) && !str.includes("[")) return run(str, { size, color: "000000", highlight: true });
  return markerRuns(str, { size, color: "000000" });
}

// Dùng cho chữ thường trong form: chỉ tô cụm trong ngoặc vuông và cụm số có "?", không tô cả câu hỏi
export function textRuns(text, size = 24) {
  const str = String(text ?? "");
  const style = { size, color: "000000" };
  let out = "";
  let last = 0;
  for (const m of str.matchAll(NUMBER_QUERY_RE)) {
    if (m[1]) continue;
    if (m.index > last) out += markerRuns(str.slice(last, m.index), style);
    out += run(m[0], { ...style, highlight: true });
    last = m.index + m[0].length;
  }
  return last < str.length || !out ? out + markerRuns(str.slice(last), style) : out;
}

export const cleanLines = (lines = []) => lines.map(cleanFinalLine).filter((l) => !isBlankLine(l));
export const toParas = (lines, size) => lines.map((l) => para(textRuns(l, size), { before: 40, after: 40 })).join("");

// Dựng các đoạn chữ thường theo cỡ chữ của đoạn neo (dùng chung cho mục 3, tham chiếu nhiệt 4d, mục 2c/4fg/6)
export function renderFinalLines(xml, anchorParaId, lines = []) {
  const items = cleanLines(lines);
  return items.length > 0 ? toParas(items, getParaSize(xml, anchorParaId, 24)) : "";
}

// Mục 1: nhãn định danh không bao giờ in ra (quy chế ẩn danh)
const PII_LABEL_RE =
  /^(?:(?:họ(?:\s+và)?\s+tên|(?:số\s+)?điện\s+thoại|sđt|địa\s+chỉ|e-?mail|cccd|cmnd)[^:=]{0,20}|(?:tên(?:\s+(?:bn|bệnh\s+nhân|người\s+bệnh))?|bệnh\s+nhân|đt)\s*)[:=]/i;
// [nhãn trong bản nháp, paraId ô bảng 1, ô đó đã chứa đúng giá trị này chưa]
const same = (cell, v) => cell === v;
const SEC1_CELLS = [
  [/^Mã\s*ca(?:\s*khám)?$/i, "11734588", (cell, v) => cell.includes(`Mã ca ${v} ·`)],
  [/^Mã\s*hồ\s*sơ$/i, "11734588", (cell, v) => cell.endsWith(`Mã hồ sơ ${v}`)],
  [/^Ngày\s*khám$/i, "2BF7F6C7", same],
  [/^Giới\s*tính$/i, "27BF9F39", same],
  [/^Năm\s*sinh$/i, "56EA42A2", same],
  [/^Tuổi$/i, "6A2B3D0A", (cell, v) => v === cell || v === `${cell} tuổi`],
  [/^Chiều\s*cao$/i, "11EA31B8", same],
  [/^(?:Cân\s*nặng|Thể\s*trọng)$/i, "0F2344E3", (cell, v) => [v, `${v} kg`].includes(cell.split(" (BMI ")[0])],
  [/^BMI$/i, "0F2344E3", (cell, v) => cell.includes(`(BMI ${v.replace(/(\d)\.(\d)/, "$1,$2")})`)],
];

const unescapeXml = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const paraText = (xml, id) => unescapeXml([...getParaXml(xml, id).matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(""));

// Ý Mục 1 đã nằm trong ô bảng thì không in lại. So với chữ THẬT trong ô: khác (bác sĩ sửa) thì vẫn in để không mất chữ
function inPersonalTable(xml, part) {
  const [, label, value] = part.match(/^([^:]+):\s*(.*)$/) ?? [];
  const hit = label && SEC1_CELLS.find(([re]) => re.test(label.trim()));
  return Boolean(hit) && hit[2](paraText(xml, hit[1]), value);
}

// Dòng "Phiên khám" do code ghép dùng "—" khi hồ sơ thiếu phòng/chuyên khoa: bỏ các mảnh chỉ có "—" (không phải chữ bác sĩ)
function dropSessionDashes(part) {
  const s = part.trim();
  if (!/^Phiên\s*khám\s*:/i.test(s)) return s;
  return s.split(/\s*·\s*/).filter((seg) => !/^(?:[^:]*:\s*)?[—–-]+$/.test(seg.trim())).join(" · ");
}

// Phần Mục 1 không có ô trong bảng 1 (phiên khám, nghề nghiệp...) in thành đoạn chữ thường ngay sau bảng
function fillSection1Rest(xml, lines = []) {
  const rest = lines
    .map(cleanFinalLine)
    .filter((line) => !/^(?:#\s*)?1\s*\/\s*THÔNG\s+TIN\s+CÁ\s+NHÂN[^:]*$/i.test(line))
    .map((line) => line.split("|").map(dropSessionDashes).filter((s) => !isBlankLine(s) && !PII_LABEL_RE.test(s) && !inPersonalTable(xml, s)).join(" | "));
  return insertBeforePara(xml, "22E16BA2", renderFinalLines(xml, "22E16BA2", rest));
}

// Điền toàn bộ các mục chữ thật (1 phần thừa, 2a, 2b, 2c, 4fg, 5 ghi chú thêm, 6) cho chế độ "final" (4a-4c ở viet-y-inline-vitals.js)
export function fillVietYInlineSections(xml, parsedDraft) {
  let out = fillSection1Rest(xml, parsedDraft.sec1);
  const sec2a = cleanLines(parsedDraft.sec2a);
  if (sec2a.length === 1) out = setParaRuns(out, "3CEAE458", textRuns(sec2a[0], getParaSize(out, "3CEAE458", 24)), { append: true });
  else if (sec2a.length > 1) out = insertAfterPara(out, "3CEAE458", renderFinalLines(out, "3CEAE458", sec2a));
  const sec2b = cleanLines(parsedDraft.sec2b);
  if (sec2b.length > 0) {
    // Mẫu kết thúc bằng một dấu cách: bỏ đi để ra "…trị: Muốn…" chứ không phải "…trị : Muốn…"
    const head = getParaXml(out, "1A46CA2E").replace(/[ \t]+(<\/w:t><\/w:r><\/w:p>)$/, "$1");
    out = replaceParaXml(out, "1A46CA2E", head);
    out = setParaRuns(out, "1A46CA2E", textRuns(sec2b[0].startsWith(":") ? sec2b[0] : `: ${sec2b[0]}`, getParaSize(out, "1A46CA2E", 24)), { append: true });
    if (sec2b.length > 1) out = insertAfterPara(out, "1A46CA2E", renderFinalLines(out, "1A46CA2E", sec2b.slice(1)));
  }
  out = insertAfterPara(out, "28C701C2", renderFinalLines(out, "28C701C2", parsedDraft.sec2c));
  out = insertAfterPara(out, "55F5A587", renderFinalLines(out, "55F5A587", parsedDraft.sec4fg));
  const extraSec5 = (parsedDraft.sec5 ?? []).filter((l) => !/Định\s+danh\s+mạch\s+viết\s+tay\s*:/i.test(l));
  return insertAfterPara(insertBeforePara(out, "5C40B923", renderFinalLines(out, "5C40B923", extraSec5)), "3A0B5B57", renderFinalLines(out, "3A0B5B57", parsedDraft.sec6));
}
