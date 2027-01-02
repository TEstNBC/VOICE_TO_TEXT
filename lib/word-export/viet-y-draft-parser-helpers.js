// Hằng số, regex nhận dạng mục và hàm nhận diện tiểu mục dùng cho bộ phân tích bản nháp Việt Y.
// Tách riêng khỏi viet-y-draft-parser.js để file chính gọn; T126d siết luật bỏ tiêu đề và cụm giữ chỗ.

import { EXACT_BRACKET_PLACEHOLDER_SOURCE } from "./viet-y-placeholder.js";

export const MAJOR_SECTION_RULES = [
  ["sec1", /^(?:[-*•#]\s*)?1\s*\/\s*/i],
  ["sec2a", /^(?:[-*•#]\s*)?2\s*\/\s*/i],
  ["sec3Notes", /^(?:[-*•#]\s*)?3\s*\/\s*/i],
  ["sec4a", /^(?:[-*•#]\s*)?4\s*\/\s*/i],
  ["sec5", /^(?:[-*•#]\s*)?5\s*\/\s*/i],
  ["sec6", /^(?:[-*•#]\s*)?6\s*\/\s*/i],
  ["skip", /^(?:[-*•#]\s*)?PHỤ\s+LỤC\s*[AB]\b/i],
];

export const SUB_BUCKET_RULES = {
  sec2: [
    ["sec2a", /^(?:[-*•]\s*)?(?:\(a\)|2a\b|Nguyên nhân đến khám)/i],
    ["sec2b", /^(?:[-*•]\s*)?(?:\(b\)|2b\b|Đề nghị|Ưu tiên của BN|Quý BN quan tâm)/i],
    ["sec2c", /^(?:[-*•]\s*)?(?:\(c\)|2c\b|Bảng\s*Stick)/i],
  ],
  sec4: [
    ["sec4a", /^(?:[-*•]\s*)?(?:\(a\)|4a\b|Áp huyết|Huyết áp|Chuẩn\s*I\b)/i],
    ["sec4b", /^(?:[-*•]\s*)?(?:\(b\)|4b\b|pH\s+nước|Chuẩn\s*II\b.*pH)/i],
    ["sec4c", /^(?:[-*•]\s*)?(?:\(c\)|4c\b|Glucose)/i],
    ["sec4dLines", /^(?:[-*•]\s*)?(?:\(d\)|4d\b|Bảng\s*Nhiệt|Nhiệt\s*lưu|Chuẩn\s*III\b)/i],
    ["sec4eLines", /^(?:[-*•]\s*)?(?:\(e\)|4e\b|Bảng\s*PI|Lưu\s*lượng\s*thẩm\s*thấu|Chuẩn\s*IV\b)/i],
    ["sec4fg", /^(?:[-*•]\s*)?(?:\([fg]\)|4[fg]\b|HCH|Tiêm\s*vaccin|Tóm\s*lược|Tiền\s*sử|Ưu\s*tiên\s*cắt)/i],
  ],
};

// Ký hiệu tiểu mục đầu dòng: (a)..(g), 2a..2c, 4a..4g
const SUB_MARKER_PREFIX_RE = /^(?:\([a-g]\)|[24][a-g](?:[.)])?(?=\s|$))\s*/i;
// Chỉ nhận đúng ngoặc ngưỡng do mẫu 4(e) sinh ra để không nuốt ghi chú trong ngoặc của bác sĩ (T126f)
const PI_TEMPLATE_PAREN = "(?:\\s*\\(\\s*Tay\\s*>\\s*3,5\\s*[–-]\\s*<\\s*9\\s*\\|\\s*Chân\\s*>\\s*2,5\\s*[–-]\\s*<\\s*7\\s*\\))?";
const SEC4E_TITLE_BODY = `(?:Lưu\\s*lượng\\s*thẩm\\s*thấu(?:\\s+máu\\s+nuôi\\s+tế\\s+bào)?(?:\\s+PI(?:\\s+8\\s+kinh)?)?|Bảng\\s*PI(?:\\s+8\\s+kinh)?)${PI_TEMPLATE_PAREN}`;
// Tiêu đề mẫu chuẩn (không cần ký hiệu đầu dòng): trùng trọn mới bỏ; có chữ/số thật đi kèm thì giữ dòng
const TEMPLATE_SUB_TITLES = {
  sec2a: /^Nguyên\s+nhân\s+đến\s+khám(?:\s*&\s*diễn\s+biến)?$/i,
  sec2b: /^(?:Đề\s+nghị\s*(?:\/\s*Quý\s+BN\s+quan\s+tâm|của\s+(?:BN|bệnh\s+nhân))|Quý\s+BN\s+quan\s+tâm|Ưu\s+tiên\s+của\s+(?:BN|bệnh\s+nhân))$/i,
  sec2c: /^Bảng\s*Stick(?:\s*tiếp\s+nhận)?(?:\s*\(1\)\s*[–-]\s*\(56\))?$/i,
  sec4a: /^(?:Áp\s+huyết|Huyết\s+áp)\s*[–-]\s*Nhịp\s+tim(?:\s*[–-]\s*SpO2)?$/i,
  sec4b: /^pH\s+nước\s+tiểu\s*[&/]\s*pH\s+nước\s+bọt$/i,
  sec4c: /^Glucose\s+huyết$/i,
  sec4dLines: /^(?:Nhiệt\s*lưu\s+chuẩn\s+3\s+vùng|Bảng\s*Nhiệt(?:\s*lưu(?:\s*(?:chuẩn\s*)?3\s+vùng)?)?)$/i,
  sec4eLines: new RegExp(`^${SEC4E_TITLE_BODY}$`, "i"),
  sec4fg: /^(?:Tiêm\s*chủng\s*\/\s*F0|Tiền\s*sử,\s*(?:ưu\s*tiên\s*cắt\s*nguy\s*cơ\s*&\s*)?ghi\s*chú\s*bác\s*sĩ)$/i,
};
// Phần tên tiểu mục được phép đi sau ký hiệu (a)..(g)/4a..; nếu còn chữ hoặc số thật phía sau thì phải giữ dòng
const MARKED_SUB_TITLES = {
  sec2a: /^(?:X|Nguyên\s+nhân(?:\s+đến\s+khám(?:\s*&\s*diễn\s+biến)?)?|Lý\s+do(?:\s+đến)?\s+khám|Bệnh\s+sử)?$/i,
  sec2b: /^(?:X|Đề\s+nghị(?:\s*(?:\/\s*Quý\s+BN\s+quan\s+tâm|của\s+(?:BN|bệnh\s+nhân)))?|Quý\s+BN\s+quan\s+tâm|Ưu\s+tiên(?:\s+(?:khám|của\s+(?:BN|bệnh\s+nhân)))?)?$/i,
  sec2c: /^(?:X|Bảng\s*Stick(?:\s*(?:tiếp\s+nhận|triệu\s+chứng))?(?:\s*\(1\)\s*[–-]\s*\(56\))?)?$/i,
  sec4a: /^(?:X|(?:Áp\s+huyết|Huyết\s+áp)(?:\s*[–-]\s*Nhịp\s+tim(?:\s*[–-]\s*SpO2)?)?|Chuẩn\s*I(?:\s*[–-]\s*(?:Áp\s+huyết|Huyết\s+áp)(?:\s*[–-]\s*Nhịp\s+tim(?:\s*[–-]\s*SpO2)?)?)?)?$/i,
  sec4b: /^(?:X|pH(?:\s+nước\s+tiểu(?:\s*[&/]\s*(?:pH\s+)?nước\s+bọt)?)?|Chuẩn\s*II(?:\s*[–-]\s*(?:đo\s+)?pH(?:\s+nước\s+tiểu(?:\s*[&/]\s*(?:pH\s+)?nước\s+bọt)?)?)?)?$/i,
  sec4c: /^(?:X|Glucose(?:\s+huyết)?)?$/i,
  sec4dLines: /^(?:X|(?:Bảng\s*)?Nhiệt\s*lưu(?:\s*(?:chuẩn\s*)?3\s+vùng)?|Chuẩn\s*III(?:\s*[–-]\s*(?:Bảng\s*)?Nhiệt\s*lưu(?:\s*(?:chuẩn\s*)?3\s+vùng)?)?)?$/i,
  sec4eLines: new RegExp(`^(?:X|${SEC4E_TITLE_BODY}|Chuẩn\\s*IV(?:\\s*[–-]\\s*${SEC4E_TITLE_BODY})?)?$`, "i"),
  sec4fg: /^(?:X|Tiêm\s*(?:chủng(?:\s*\/\s*F0)?|vaccin)|HCH|Tóm\s*lược|Tiền\s*sử(?:,\s*(?:ưu\s*tiên(?:\s*cắt\s*nguy\s*cơ)?(?:\s*&\s*ghi\s*chú\s*bác\s*sĩ)?|ghi\s*chú\s*bác\s*sĩ))?|Ưu\s*tiên\s*cắt\s*nguy\s*cơ)?$/i,
};

// Chỉ bỏ dòng giữ chỗ khi ngoặc đúng trọn là cụm do code sinh (viet-y-placeholder.js) và không có chữ thật bên ngoài
export const SKIP_YBS_RE = new RegExp(
  `^[-•*]?\\s*YBS\\s+(?:kết luận|nhận định)\\s*[:=]\\s*${EXACT_BRACKET_PLACEHOLDER_SOURCE}\\s*$`,
  "i"
);
export const SKIP_LINE_PATTERNS = {
  sec3Notes: /\[Nguồn:\s*xét nghiệm\]\s*$/i,
  sec4a: SKIP_YBS_RE,
  sec4b: SKIP_YBS_RE,
  sec4c: SKIP_YBS_RE,
  sec5: new RegExp(
    `^[-•*]?\\s*Bảng\\s+Lục\\s+bộ(?:\\s*\\(\\s*Thốn\\s*[–-]\\s*Quan\\s*[–-]\\s*Xích(?:\\s+Trái\\s*\\/\\s*Phải)?\\s*\\)|\\s+mạch)?\\s*[:=]\\s*${EXACT_BRACKET_PLACEHOLDER_SOURCE}\\s*$`,
    "i"
  ),
  sec6: new RegExp(
    `^[-•*]?\\s*(?:\\(1\\)\\s*[–-]\\s*\\(10\\)(?:\\s*(?:Định\\s+hướng(?:\\s*[&/]\\s*chỉ\\s+định\\s+điều\\s+trị)?|ghi\\s+chú))?\\s*[:=]\\s*${EXACT_BRACKET_PLACEHOLDER_SOURCE}|Mục\\s*7\\s*\\/\\s*[–-]\\s*12\\s*\\/[^\\n]*)\\s*$`,
    "i"
  ),
};
// Dòng tham chiếu của mục 4d: tách riêng để không bao giờ bị đọc thành số đo nhiệt
export const TEMP_REFERENCE_RE = /^[^\p{L}\p{N}]*Tham chiếu(?: ghi trong nguồn|\s*:)/iu;
export const TEMP_MATCHERS = { head: /đầu\s*\(đo|\btrán\b|^[-*•\s]*đầu\b/i, palm: /bàn\s*tay|tay\s*phải/i, sole: /bàn\s*chân|chân/i };
export const PI_MATCHERS = {
  phoi: /(?<!\p{L})(?:phổi|phoi|phế)(?!\p{L})/iu,
  tambao: /(?<!\p{L})(?:tâm\s*bào|tam\s*bao)(?!\p{L})/iu,
  daitrang: /(?<!\p{L})(?:đ\.?\s*tràng|đại\s*tràng|đại\s*trường|dai\s*trang|d\.?\s*trang)(?!\p{L})/iu,
  cotim: /(?<!\p{L})(?:cơ\s*tim|co\s*tim|tâm(?!\s*bào))(?!\p{L})/iu,
  canty: /(?<!\p{L})(?:can\s*[-–]?\s*t[ỳì]|can\s*ty|can)(?!\p{L})/iu,
  daday: /(?<!\p{L})(?:dạ\s*dày|da\s*day)(?!\p{L})/iu,
  than: /(?<!\p{L})(?:thận|than)(?!\p{L})/iu,
  mat: /(?<!\p{L})(?:mật(?=\s*\()|mật(?!\s*độ)|mat(?=\s*\()|đởm)(?!\p{L})/iu,
};
// Xác định tiểu mục trong Mục 2 và Mục 4 khi gặp dòng đánh dấu (a), (b), (c)...
export function detectSubBucket(line, currentBucket) {
  const group = currentBucket.startsWith("sec2") ? SUB_BUCKET_RULES.sec2 : currentBucket.startsWith("sec4") ? SUB_BUCKET_RULES.sec4 : null;
  const hit = group?.find(([, re]) => re.test(line));
  return hit ? hit[0] : null;
}

// Kiểm tra dòng đã khớp detectSubBucket có trọn vẹn là tiêu đề tiểu mục hay chứa chữ/số thật
export function isPureSubHeading(line, subBucket) {
  if (!subBucket || line.includes("[Nguồn:") || /[:=]/.test(line)) return false;
  const stripped = line.replace(/^[-*•]\s*/, "").trim();
  if (TEMPLATE_SUB_TITLES[subBucket]?.test(stripped)) return true;
  if (!SUB_MARKER_PREFIX_RE.test(stripped)) return false;
  const rest = stripped.replace(SUB_MARKER_PREFIX_RE, "").trim();
  return Boolean(MARKED_SUB_TITLES[subBucket]?.test(rest));
}
export const UNCERTAIN_CELL_RE = /\[[^\]\n]*(?:\?|không\s+rõ)[^\]\n]*\]/i;
export const GENERIC_MARKER_RE = /^\[\s*(?:(?:chữ\s*)?không\s+rõ|\?)\s*\]$/i;
