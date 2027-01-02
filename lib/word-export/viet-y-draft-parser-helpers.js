// Hằng số, regex nhận dạng mục và hàm nhận diện tiểu mục dùng cho bộ phân tích bản nháp Việt Y.
// Tách riêng khỏi viet-y-draft-parser.js để file chính gọn; luật bỏ dòng chờ điền dùng chung isBlankLine.

import { isBlankLine } from "./viet-y-placeholder.js";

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

const LAB_SOURCE_LINE_RE = /\[Nguồn:\s*xét nghiệm\]\s*$/i;
const YBS_PREFIX_RE = /^[-•*–—]?\s*YBS\s+(?:kết\s+luận|nhận\s+định)\s*[:=]/i;
const LUC_BO_PREFIX_RE = /^[-•*–—]?\s*Bảng\s+Lục\s+bộ(?![\p{L}\p{M}])/iu;
const SEC6_PLAN_PREFIX_RE = /^[-•*–—]?\s*\(1\)\s*[–-]\s*\(10\)/i;
// Chỉ bỏ đúng dòng Mục 7/–12/ do code sinh ra; dòng "Mục 7/..." bác sĩ tự gõ khác câu này thì giữ lại
export const GENERATED_MUC7_12_RE =
  /^[-•*–—]?\s*Mục\s*7\s*\/\s*[–-]\s*12\s*\/\s*Phác\s+đồ\s*&\s*hướng\s+dẫn\s+chuẩn\s+Phòng\s+khám\s+Việt\s+Y\s*:\s*\[\s*ghép\s+khung\s+chuẩn\s+khi\s+xuất\s+Word\s*\]\s*$/i;

// Chỉ bỏ dòng xét nghiệm (đã có bảng riêng), dòng Mục 7/–12/ do code sinh, và đúng dòng chờ điền theo isBlankLine
export function shouldSkipDraftLine(bucket, line) {
  const text = String(line ?? "").trim();
  if (bucket === "sec3Notes") return LAB_SOURCE_LINE_RE.test(text);
  if (bucket === "sec4a" || bucket === "sec4b" || bucket === "sec4c") return YBS_PREFIX_RE.test(text) && isBlankLine(text);
  if (bucket === "sec5") return LUC_BO_PREFIX_RE.test(text) && isBlankLine(text);
  if (bucket === "sec6") return GENERATED_MUC7_12_RE.test(text) || (SEC6_PLAN_PREFIX_RE.test(text) && isBlankLine(text));
  return false;
}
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
