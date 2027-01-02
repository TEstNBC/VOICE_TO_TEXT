// Chế độ "final" cho file Word tải về (T126): điền chữ thật trực tiếp vào đúng chỗ trong mẫu gốc Việt Y,
// bỏ khung BẢN NHÁP, bỏ [Nguồn:] và chữ giữ chỗ; giá trị không khớp chỗ trống rơi xuống đoạn dưới để không mất chữ.

import { getParaSize, getParaXml, insertAfterPara, insertBeforePara, replaceParaXml, setParaRuns } from "./ooxml-edit.js";
import { para, run } from "./ooxml-xml.js";
import { cleanFinalLine, isBlankLine, isPlaceholderText, replacePlaceholders } from "./viet-y-placeholder.js";

export { cleanFinalLine, isBlankLine, isPlaceholderText };

// Chỉ nhận là dòng mạch khi nhãn đứng đầu dòng (cho phép gạch đầu dòng phía trước)
const PULSE_LINE_RE = /^(?:[-*•–—]\s*)?Định\s+danh\s+mạch\s+viết\s+tay\s*:\s*(.*)$/i;
// "không có" / "—": không đưa vào ô mạch nhưng vẫn in nguyên dòng ở ghi chú thêm Mục 5
const NO_PULSE_KEEP_RE = /^(?:không\s+có|[—–-]+)\.?$/i;
const UNCERTAIN_TEXT_RE = /\?|không\s+rõ/i;
// Ở chế độ final, cụm giữ chỗ đã đổi thành "……"; mọi cụm [ngoặc vuông] còn lại đều là chữ thật cần tô vàng,
// kèm cụm số có dấu "?" đứng ngoài ngoặc (câu hỏi bình thường không bị tô).
const FINAL_HIGHLIGHT_RE = /\[[^\]\n]+\]|\d+(?:[.,/]\d+)*\s?(?:°C|%)?\?/g;

// Phân loại Mục 5 (chế độ final): mạch thật đầu tiên vào ô mạch; mạch thật sau và "không có"/"—" xuống ghi chú thêm; chỗ trống thì bỏ
export function splitSec5FinalLines(sec5Lines = []) {
  let cellPulse = "";
  const extraLines = [];
  for (const raw of sec5Lines ?? []) {
    const cleaned = cleanFinalLine(raw);
    const m = cleaned.match(PULSE_LINE_RE);
    if (!m) {
      if (!isBlankLine(cleaned)) extraLines.push(cleaned);
      continue;
    }
    const val = m[1].trim();
    if (isPlaceholderText(val)) continue;
    if (!cellPulse && !NO_PULSE_KEEP_RE.test(val)) cellPulse = val;
    else extraLines.push(cleaned.replace(/^[-*•–—]\s*/, ""));
  }
  return { cellPulse, extraLines };
}

// Dùng cho chữ thường trong form: thay chữ giữ chỗ bằng "……", tô vàng mọi ngoặc vuông còn lại và cụm số có "?"
export function textRuns(text, size = 24) {
  const str = replacePlaceholders(text);
  const style = { size, color: "000000" };
  let out = "";
  let last = 0;
  for (const m of str.matchAll(FINAL_HIGHLIGHT_RE)) {
    if (m.index > last) out += run(str.slice(last, m.index), style);
    out += run(m[0], { ...style, highlight: true });
    last = m.index + m[0].length;
  }
  return last < str.length || !out ? out + run(str.slice(last), style) : out;
}

// Dùng cho Ô BẢNG: thay chữ giữ chỗ giữa câu bằng "……"; ô chưa chắc không có ngoặc vuông thì tô vàng cả chữ,
// còn ô có ngoặc vuông thì tô vàng từng cụm ngoặc vuông ([BS điền: ...], [BS xác nhận], [35,9?]...).
export function finalRuns(text, size = 24) {
  const str = replacePlaceholders(text);
  if (UNCERTAIN_TEXT_RE.test(str) && !str.includes("[")) return run(str, { size, color: "000000", highlight: true });
  return textRuns(str, size);
}

export const cleanLines = (lines = []) => lines.map(cleanFinalLine).filter((l) => !isBlankLine(l));
export const toParas = (lines, size) => lines.map((l) => para(textRuns(l, size), { before: 40, after: 40 })).join("");

// Dựng các đoạn chữ thường theo cỡ chữ của đoạn neo (dùng chung cho mục 3, tham chiếu nhiệt 4d, mục 2c/4fg/6)
export function renderFinalLines(xml, anchorParaId, lines = []) {
  const items = cleanLines(lines);
  return items.length > 0 ? toParas(items, getParaSize(xml, anchorParaId, 24)) : "";
}

// Mục 1: nhãn định danh luôn bỏ theo quy chế ẩn danh; riêng "người nhà"/"thân nhân" chỉ bỏ khi phần sau giống tên người (T126f)
const STRICT_PII_LABEL_RE =
  /^(?:(?:họ(?:\s+và)?\s+tên|(?:số\s+)?điện\s+thoại|sđt|địa\s+chỉ|e-?mail|cccd|cmnd)[^:=]{0,20}[:=]|(?:tên(?:\s+(?:bn|bệnh\s+nhân|người\s+bệnh|người\s+nhà))?|bệnh\s+nhân|đt)\s*[:=]|(?:họ(?:\s+và)?\s+tên|tên\s+(?:bn|bệnh\s+nhân|người\s+bệnh|người\s+nhà))(?:\s+(?:bn|bệnh\s+nhân|người\s+bệnh|người\s+nhà))?\s+\S)/i;
const RELATIVE_LABEL_RE =
  /^(?:người\s+nhà|thân\s+nhân)(?:\s+(?:(?:của\s+)?(?:bn|bệnh\s+nhân|người\s+bệnh)|liên\s+hệ|đi\s+cùng))?(?:\s*\([^)\n]{1,40}\))?(?:\s*[:=–—-]\s*|\s+)(.+)$/iu;
// Bỏ từ quan hệ, xưng hô đứng trước phần tên sau nhãn người nhà/thân nhân (không phân biệt hoa thường, T126g, T126h)
const KINSHIP_PREFIX_RE =
  /^(?:(?:mẹ|bố|cha|con\s+trai|con\s+gái|con\s+dâu|con\s+rể|con|dâu|rể|cháu|vợ|chồng|anh|chị|em|cô|chú|bác|ông|bà|tên|là)(?!\p{L})(?:\s*[,:=–—-]\s*|\s+))+/iu;
// Cụm viết hoa toàn bộ chỉ là tên khi từ đầu là họ thường gặp để không bỏ nhầm viết tắt y khoa như BN THA, COPD (T126h)
const COMMON_UPPER_SURNAMES =
  "NGUYỄN|TRẦN|LÊ|PHẠM|HOÀNG|HUỲNH|PHAN|VŨ|VÕ|ĐẶNG|BÙI|ĐỖ|HỒ|NGÔ|DƯƠNG|LÝ|ĐINH|TRƯƠNG|LƯƠNG|MAI|ĐÀO|TRỊNH|CAO|ĐOÀN|LÂM|TÔ|TẠ|HÀ|THÁI|CHU|CHÂU|QUÁCH";
// Không dùng cờ i: dạng viết hoa chữ đầu (Lê Thị Giả) giữ luật 2 từ liền nhau; dạng viết hoa toàn bộ phải mở đầu bằng họ thường gặp
const TITLE_NAME_HEAD_RE = /^\p{Lu}\p{Ll}+\s+\p{Lu}\p{Ll}+(?!\p{L})/u;
const UPPER_NAME_HEAD_RE = new RegExp(`^(?:${COMMON_UPPER_SURNAMES})\\s+\\p{Lu}{2,}(?!\\p{L})`, "u");

export function isIdentityLine(line) {
  const text = String(line ?? "").trim().replace(/^[-*•–—]\s*/, "");
  if (!text) return false;
  if (STRICT_PII_LABEL_RE.test(text)) return true;
  const rel = text.match(RELATIVE_LABEL_RE);
  if (!rel) return false;
  const afterKinship = rel[1].trim().replace(KINSHIP_PREFIX_RE, "").normalize("NFC");
  return TITLE_NAME_HEAD_RE.test(afterKinship) || UPPER_NAME_HEAD_RE.test(afterKinship);
}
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
export function dropSessionDashes(part) {
  const s = part.trim();
  if (!/^Phiên\s*khám\s*:/i.test(s)) return s;
  return s.split(/\s*·\s*/).filter((seg) => !/^(?:[^:]*:\s*)?[—–-]+$/.test(seg.trim())).join(" · ");
}

// Phần Mục 1 không có ô trong bảng 1 (phiên khám, nghề nghiệp...) in thành đoạn chữ thường ngay sau bảng
function fillSection1Rest(xml, lines = []) {
  const rest = lines
    .map(cleanFinalLine)
    .filter((line) => !/^(?:#\s*)?1\s*\/\s*THÔNG\s+TIN\s+CÁ\s+NHÂN[^:]*$/i.test(line))
    .map((line) => line.split("|").map(dropSessionDashes).filter((s) => !isBlankLine(s) && !isIdentityLine(s) && !inPersonalTable(xml, s)).join(" | "));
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
  const { extraLines } = splitSec5FinalLines(parsedDraft.sec5);
  const sec5Frag = extraLines.length > 0 ? toParas(extraLines, getParaSize(out, "5C40B923", 24)) : "";
  return insertAfterPara(insertBeforePara(out, "5C40B923", sec5Frag), "3A0B5B57", renderFinalLines(out, "3A0B5B57", parsedDraft.sec6));
}
