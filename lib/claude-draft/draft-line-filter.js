// Bộ lọc từng dòng và cặp dòng liền kề cho bản nháp HSBA từ Claude: chặn thuốc kèm liều, chẩn đoán,
// dòng giả tiêu đề làm Word xếp nhầm mục, chữ Kirin/Hy Lạp lách bộ lọc và gắn nhãn ", Claude đọc".

import { hasDrugWithDose, isClaudeDiagnosisOrRx } from "./claude-rx-patterns.js";
import { isClaudeExtraBlocked, isClaudeExtraBlockedT88 } from "./claude-extra-block.js";
import {
  containsUnauthorisedDiagnosisOrRx,
  isBlockedSectionHeading,
  maskResidualPii,
  normalizeNoAccent,
} from "../merge/pii-and-rx-guard.js";
import { TANG_DISEASE_LINE_START_RE } from "../merge/new-order-intent.js";
import { unifyDigitDashes } from "../temp-sources/transcript-text.js";
import { MAJOR_SECTION_RULES, detectSubBucket } from "../word-export/viet-y-draft-parser-helpers.js";

const SOURCE_TAG_ANY_RE = /\[Nguồn:\s*([^\]]+)\]/gi;
const LEADING_BULLET_RE = /^[-*•–—]+\s*/;
const APPENDIX_ANY_RE = /^(?:[-*•#–—]\s*)?PHỤ\s+LỤC\b/i;
const EXPLICIT_SUB_MARKER_RE = /^(?:[-*•#–—]\s*)?(?:\([a-g]\)|[24][a-g]\b|Chuẩn\s*(?:I{1,3}|IV)\b)/i;
// T105: dòng sau mở đầu đúng bằng "Đang dùng"/"Đang uống" là câu mới, không phải nửa sau của một từ bị cắt
const SELF_REPORT_LINE_START_RE = /^Đang\s+(?:dùng|uống)(?![\p{L}\p{M}])/u;
// Bỏ cả dấu câu/ký hiệu/ký tự ẩn ngay sau "Đang dùng" ("Đang dùng: thuốc ...") để câu soát ghép sát vào A
const SELF_REPORT_PREFIX_RE = /^Đang\s+(?:dùng|uống)[\s\p{P}\p{S}\p{Cf}]*/u;
// Dòng trước kết thúc bằng động từ chỉnh thuốc ("Tự ngưng", "Hạ liều", "Thay bằng"...) thì vẫn soát bản nối sát (văn bản đã bỏ dấu)
const ADJUST_TAIL_RE =
  /(?:^|\s)(?:(?:tu|tam|dieu)\s+)?(?:ngung|dung|bo|giam|tang|thay|doi|them|chuyen|ha|cat|bot|thoi|chinh|nang)(?:\s+(?:lieu|thuoc|uong|han|bang|the|sang|bot|dung))?$/;
const YBS_CONCLUSION_RE = /\bybs\s+(?:ket\s+luan|nhan\s+dinh)\b/;
const VALID_MICRO_UNIT_RE = /(?<![\p{L}])[\u00B5\u03BC](?:mol|iu|ui|kat|g|l|m|u)\b/giu;
const CYRILLIC_RE = /\p{Script=Cyrillic}/u;
const MIXED_LATIN_GREEK_RE = /\p{Script=Latin}\p{M}*\p{Script=Greek}|\p{Script=Greek}\p{M}*\p{Script=Latin}/u;
// Chữ Hy Lạp đứng đầu mã xét nghiệm viết hoa (γGT, αFP) là hợp lệ; chữ Hy Lạp giữa từ (Amlοdipin) vẫn bị chặn
const GREEK_LAB_PREFIX_RE = /(?<![\p{L}\p{M}])\p{Script=Greek}(?=\p{Lu}{2,}(?![\p{Ll}]))/gu;

const WORD_BUCKET_BY_BLOCK = {
  sec2a: "sec2a",
  sec2b: "sec2b",
  sec2c: "sec2c",
  sec4a: "sec4a",
  sec4b: "sec4b",
  sec4c: "sec4c",
  sec4d: "sec4dLines",
  sec4e: "sec4eLines",
  sec4f: "sec4fg",
  sec4fg: "sec4fg",
};

export { hasDrugWithDose };

// Chặn chữ Kirin hoặc chữ Hy Lạp cài lẫn trong từ Latin để lách bộ lọc; giữ đơn vị y khoa µmol, µg, °C
export function hasMixedCyrillicOrGreek(text) {
  const raw = String(text ?? "");
  if (CYRILLIC_RE.test(raw)) return true;
  const withoutUnits = raw.replace(VALID_MICRO_UNIT_RE, " ").replace(GREEK_LAB_PREFIX_RE, "");
  if (MIXED_LATIN_GREEK_RE.test(withoutUnits)) return true;
  const nfkcWithoutUnits = withoutUnits.normalize("NFKC").replace(VALID_MICRO_UNIT_RE, " ").replace(GREEK_LAB_PREFIX_RE, "");
  return MIXED_LATIN_GREEK_RE.test(nfkcWithoutUnits);
}

function isMajorHeadingLike(text) {
  return APPENDIX_ANY_RE.test(text) || MAJOR_SECTION_RULES.some(([, re]) => re.test(text));
}

// Chặn dòng không trùng khung nhưng giống tiêu đề mục lớn/tiểu mục làm bộ đọc Word xếp nhầm mục
export function matchesWordBucketHeading(line, blockKey) {
  const trimmed = String(line ?? "").trim();
  const nfkcTrimmed = unifyDigitDashes(trimmed.normalize("NFKC")).trim();
  if (isMajorHeadingLike(trimmed) || isMajorHeadingLike(nfkcTrimmed)) return true;
  if (EXPLICIT_SUB_MARKER_RE.test(trimmed) || EXPLICIT_SUB_MARKER_RE.test(nfkcTrimmed)) return true;

  const targetBucket = WORD_BUCKET_BY_BLOCK[blockKey];
  if (!targetBucket) return false;
  const hit = detectSubBucket(trimmed, targetBucket) || detectSubBucket(nfkcTrimmed, targetBucket);
  if (!hit) return false;
  // Chỉ chặn khi dòng sẽ bị bộ đọc Word kéo sang tiểu mục KHÁC; cùng tiểu mục của ô thì vô hại (ví dụ "Tiền sử ..." ở 4(g))
  return hit !== targetBucket;
}

// Kiểm tra dòng chữ IN HOA lạ (không phải bullet, không có nhãn nguồn, không có dấu ':')
function isStrangeUppercaseHeading(nfkcLine, cleaned) {
  const trimmed = nfkcLine.trim();
  if (/^[-*•]\s+/.test(trimmed) || /\[Nguồn:/i.test(trimmed) || trimmed.includes(":")) return false;
  const heading = cleaned.replace(/^#+\s*/, "").replace(/\*\*/g, "").trim();
  if (!heading || heading.length > 80 || !/\p{L}/u.test(heading)) return false;
  if (heading !== heading.toUpperCase()) return false;
  // Dòng có chữ số là giá trị đo/xét nghiệm (WBC 12,4 × 10⁹/L, HBA1C 6,5%), không phải tiêu đề mục lạ
  if (/\d/.test(heading)) return false;
  return isBlockedSectionHeading(heading);
}

export function stripBulletAndSource(text) {
  return String(text ?? "").trim().replace(LEADING_BULLET_RE, "").replace(SOURCE_TAG_ANY_RE, "").trim();
}

// strict (T151): soát như trước T150, không nới "tăng <tên bệnh>"
function isUnsafeClinicalBody(cleanedBody, strict = false) {
  if (!cleanedBody) return false;
  const norm = normalizeNoAccent(cleanedBody);
  if (!norm) return false;
  return (
    YBS_CONCLUSION_RE.test(norm) ||
    hasDrugWithDose(norm) ||
    isClaudeDiagnosisOrRx(norm) ||
    containsUnauthorisedDiagnosisOrRx(cleanedBody, { strictNewOrder: strict })
  );
}

// Lọc một dòng theo đúng bộ luật gốc trước T88: che PII theo dòng rồi soát an toàn trên bản sao NFKC
export function filterSingleLineBase(line, blockKey = "", strict = false) {
  if (hasMixedCyrillicOrGreek(line)) return null;
  if (blockKey && matchesWordBucketHeading(line, blockKey)) return null;

  const masked = maskResidualPii(line);
  const nfkc = unifyDigitDashes(masked.normalize("NFKC"));
  if (maskResidualPii(nfkc) !== nfkc) return null;

  const cleaned = stripBulletAndSource(nfkc);
  if (isUnsafeClinicalBody(cleaned, strict)) return null;
  if (cleaned && isStrangeUppercaseHeading(nfkc, cleaned)) return null;
  return masked;
}

// Kiểm tra dòng đã qua bước che PII có khớp mẫu chặn thêm T88 hay không
// t88Only=true: chỉ mẫu T88 gốc (bước 3 của draft-format); mặc định thêm mẫu T103
export function isExtraBlockedLine(maskedLine, t88Only = false) {
  return (t88Only ? isClaudeExtraBlockedT88 : isClaudeExtraBlocked)(
    normalizeNoAccent(stripBulletAndSource(unifyDigitDashes(String(maskedLine ?? "").normalize("NFKC"))))
  );
}

// Lọc một dòng văn bản (đã chuẩn hóa NFC): chạy bộ luật gốc rồi chặn thêm mẫu T88
export function filterSingleLine(line, blockKey = "") {
  const masked = filterSingleLineBase(line, blockKey);
  if (masked === null) return null;
  return isExtraBlockedLine(masked) ? null : masked;
}

// T105/T150: chỉ bỏ bản nối sát khi B mở đầu "Đang dùng/uống" hoặc "Tăng <tên bệnh>", A không kết thúc bằng
// động từ chỉnh thuốc, và câu "A + phần sau" (bỏ chữ "Đang dùng") cũng qua bộ chặn như khi viết trên một dòng
function canSkipTightJoin(bodyA, bodyB, strict) {
  const nfcB = bodyB.normalize("NFC");
  const startsWithDisease = !strict && TANG_DISEASE_LINE_START_RE.test(normalizeNoAccent(nfcB));
  if (!SELF_REPORT_LINE_START_RE.test(nfcB) && !startsWithDisease) return false;
  const normA = normalizeNoAccent(bodyA.normalize("NFKC")).trim();
  if (ADJUST_TAIL_RE.test(normA)) return false;
  const spaced = unifyDigitDashes(`${bodyA} ${nfcB.replace(SELF_REPORT_PREFIX_RE, "")}`.normalize("NFKC"));
  if (isUnsafeClinicalBody(spaced, strict)) return false;
  return !isClaudeExtraBlocked(normalizeNoAccent(spaced));
}

// Soát cặp dòng liền nhau theo đúng bộ luật gốc trước T88 (chặn tách PII, tiêu đề, chẩn đoán/thuốc qua 2 dòng)
export function isJoinedPairBlockedBase(lineA, lineB, strict = false) {
  const bodyA = stripBulletAndSource(lineA);
  const bodyB = stripBulletAndSource(lineB);
  if (!bodyA || !bodyB) return false;

  // Bản nối sát bắt từ/số bị cắt qua 2 dòng. Với "Đang dùng ..." thì nối sát làm mất ranh giới từ
  // ("khanđang dùng", "aptăng huyết áp") nên bỏ nhầm cả hai dòng; chỉ soát bản có dấu cách,
  // trừ khi dòng trước là động từ chỉnh thuốc ("Tự ngưng" / "Đang dùng amlodipin" vẫn bỏ như cũ).
  const forms = [`${bodyA} ${bodyB}`];
  if (!canSkipTightJoin(bodyA, bodyB, strict)) forms.push(`${bodyA}${bodyB}`);
  for (const joined of forms) {
    const nfkc = unifyDigitDashes(joined.normalize("NFKC"));
    if (maskResidualPii(nfkc) !== nfkc) return true;
    if (isMajorHeadingLike(nfkc.trim())) return true;
    if (isUnsafeClinicalBody(nfkc, strict)) return true;
  }
  return false;
}

// Soát cặp dòng liền nhau đã ghép (cả nối sát và nối cách) để chặn tách từ khóa cấm qua 2 dòng
export function isJoinedPairBlocked(lineA, lineB, t88Only = false, strict = false) {
  if (isJoinedPairBlockedBase(lineA, lineB, strict)) return true;
  const bodyA = stripBulletAndSource(lineA);
  const bodyB = stripBulletAndSource(lineB);
  if (!bodyA || !bodyB) return false;

  for (const joined of [`${bodyA} ${bodyB}`, `${bodyA}${bodyB}`]) {
    const nfkc = unifyDigitDashes(joined.normalize("NFKC"));
    // T88: mẫu chặn thêm trên bản ghép (chỉ thêm điều kiện trả true)
    if ((t88Only ? isClaudeExtraBlockedT88 : isClaudeExtraBlocked)(normalizeNoAccent(nfkc))) return true;
  }
  return false;
}

// Đổi mọi nhãn "[Nguồn: X]" của Claude thành "[Nguồn: X, Claude đọc]"; giữ quy tắc riêng cho xét nghiệm
export function rewriteClaudeSourceTags(line) {
  return String(line ?? "").replace(SOURCE_TAG_ANY_RE, (full, rawInner) => {
    const inner = String(rawInner ?? "").trim();
    if (!inner) return full;
    if (/,\s*Claude\s+đọc$/i.test(inner)) return `[Nguồn: ${inner}]`;
    if (/^xét\s+nghiệm$/i.test(inner)) return "[Nguồn: phiếu xét nghiệm, Claude đọc]";
    return `[Nguồn: ${inner}, Claude đọc]`;
  });
}
