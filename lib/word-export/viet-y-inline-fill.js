// Hàm dùng chung cho bước điền chữ thật trên form BADT: tô vàng cụm cần bác sĩ rà soát,
// lọc dòng định danh ở Mục 1 và làm sạch dấu gạch ngang thừa ở dòng Phiên khám.

import { para, run } from "./ooxml-xml.js";
import { cleanFinalLine, isBlankLine, isPlaceholderText, replacePlaceholders } from "./viet-y-placeholder.js";

export { cleanFinalLine, isBlankLine, isPlaceholderText };

// Ở chế độ final, cụm giữ chỗ đã đổi thành "……"; mọi cụm [ngoặc vuông] còn lại đều là chữ thật cần tô vàng,
// kèm cụm số có dấu "?" đứng ngoài ngoặc (câu hỏi bình thường không bị tô).
const FINAL_HIGHLIGHT_RE = /\[[^\]\n]+\]|\d+(?:[.,/]\d+)*\s?(?:°C|%)?\?/g;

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

export const cleanLines = (lines = []) => lines.map(cleanFinalLine).filter((l) => !isBlankLine(l));
export const toParas = (lines, size) => lines.map((l) => para(textRuns(l, size), { before: 40, after: 40 })).join("");

// Mục 1: nhãn định danh luôn bỏ theo quy chế ẩn danh; riêng "người nhà"/"thân nhân" chỉ bỏ khi phần sau giống tên người (T126f)
const STRICT_PII_LABEL_RE =
  /^(?:(?:họ(?:\s+và)?\s+tên|(?:số\s+)?điện\s+thoại|sđt|địa\s+chỉ|e-?mail|cccd|cmnd)[^:=]{0,20}[:=]|(?:tên(?:\s+(?:bn|bệnh\s+nhân|người\s+bệnh|người\s+nhà))?|bệnh\s+nhân|đt)\s*[:=]|(?:họ(?:\s+và)?\s+tên|tên\s+(?:bn|bệnh\s+nhân|người\s+bệnh|người\s+nhà))(?:\s+(?:bn|bệnh\s+nhân|người\s+bệnh|người\s+nhà))?\s+\S)/i;
const RELATIVE_LABEL_RE =
  /^(?:người\s+nhà|thân\s+nhân)(?:\s+(?:(?:của\s+)?(?:bn|bệnh\s+nhân|người\s+bệnh)|liên\s+hệ|đi\s+cùng))?(?:\s*\([^)\n]{1,40}\))?(?:\s*[:=–—-]\s*|\s+)(.+)$/iu;
// Bỏ từ quan hệ (gồm cả cụm hai chữ như "anh trai", "mẹ chồng", "ông nội"), xưng hô đứng trước phần tên sau nhãn người nhà/thân nhân (T126g, T126h, T139)
const KINSHIP_PREFIX_RE =
  /^(?:(?:con\s+trai|con\s+gái|con\s+dâu|con\s+rể|anh\s+trai|chị\s+gái|em\s+trai|em\s+gái|cháu\s+nội|cháu\s+ngoại|mẹ\s+ruột|mẹ\s+vợ|mẹ\s+chồng|bố\s+ruột|bố\s+vợ|bố\s+chồng|ông\s+nội|ông\s+ngoại|bà\s+nội|bà\s+ngoại|mẹ|bố|ba|cha|con|dâu|rể|cháu|vợ|chồng|anh|chị|em|cô|chú|bác|ông|bà|tên|là)(?!\p{L})(?:\s*[,:=–—-]\s*|\s+))+/iu;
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
  // Bộ che tên chạy trước đã thay tên đầu bằng "[đã ẩn]"; vẫn coi cả dòng là dòng định danh để bỏ trọn ở Mục 1
  if (afterKinship.startsWith("[đã ẩn]")) return true;
  return TITLE_NAME_HEAD_RE.test(afterKinship) || UPPER_NAME_HEAD_RE.test(afterKinship);
}

// Dòng "Phiên khám" do code ghép dùng "—" khi hồ sơ thiếu phòng/chuyên khoa: bỏ các mảnh chỉ có "—" (không phải chữ bác sĩ)
export function dropSessionDashes(part) {
  const s = part.trim();
  if (!/^Phiên\s*khám\s*:/i.test(s)) return s;
  return s.split(/\s*·\s*/).filter((seg) => !/^(?:[^:]*:\s*)?[—–-]+$/.test(seg.trim())).join(" · ");
}
