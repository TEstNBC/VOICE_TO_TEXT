// Hằng số, regex nhận dạng mục và hàm nhận diện tiểu mục dùng cho bộ phân tích bản nháp Việt Y.
// Tách riêng khỏi viet-y-draft-parser.js để file chính gọn; không đổi logic.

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

export const SKIP_YBS_RE = /^[-•*]?\s*YBS\s+(?:kết luận|nhận định)\s*[:=]\s*\[BS[^\]]*\]\s*$/i;
export const SKIP_LINE_PATTERNS = {
  sec3Notes: /\[Nguồn:\s*xét nghiệm\]\s*$/i,
  sec4a: SKIP_YBS_RE,
  sec4b: SKIP_YBS_RE,
  sec4c: SKIP_YBS_RE,
  sec5: /^[-•*]?\s*Bảng\s+Lục\s+bộ[^\n]*\[BS[^\]]*\]\s*$/i,
  sec6: /^[-•*]?\s*(?:\(1\)\s*[–-]\s*\(10\)[^\n]*\[BS[^\]]*\]|Mục\s*7\s*\/\s*[–-]\s*12\s*\/[^\n]*)\s*$/i,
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
export const UNCERTAIN_CELL_RE = /\[[^\]\n]*(?:\?|không\s+rõ)[^\]\n]*\]/i;
export const GENERIC_MARKER_RE = /^\[\s*(?:(?:chữ\s*)?không\s+rõ|\?)\s*\]$/i;
