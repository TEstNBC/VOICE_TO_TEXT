// Bộ lọc từng dòng và cặp dòng liền kề cho bản nháp HSBA từ Claude: chặn thuốc kèm liều, chẩn đoán,
// dòng giả tiêu đề làm Word xếp nhầm mục, chữ Kirin/Hy Lạp lách bộ lọc và gắn nhãn ", Claude đọc".

import { COMMON_DRUG_NAMES, DRUG_SUFFIXES } from "../merge/bare-drug-order.js";
import {
  containsUnauthorisedDiagnosisOrRx,
  isBlockedSectionHeading,
  maskResidualPii,
  normalizeNoAccent,
} from "../merge/pii-and-rx-guard.js";
import { unifyDigitDashes } from "../temp-sources/transcript-text.js";
import { MAJOR_SECTION_RULES, detectSubBucket } from "../word-export/viet-y-draft-parser-helpers.js";

const SOURCE_TAG_ANY_RE = /\[Nguồn:\s*([^\]]+)\]/gi;
const LEADING_BULLET_RE = /^[-*•–—]+\s*/;
const APPENDIX_ANY_RE = /^(?:[-*•#–—]\s*)?PHỤ\s+LỤC\b/i;
const EXPLICIT_SUB_MARKER_RE = /^(?:[-*•#–—]\s*)?(?:\([a-g]\)|[24][a-g]\b|Chuẩn\s*(?:I{1,3}|IV)\b)/i;
const YBS_CONCLUSION_RE = /\bybs\s+(?:ket\s+luan|nhan\s+dinh)\b/;
const VALID_MICRO_UNIT_RE = /(?<![\p{L}])[\u00B5\u03BC](?:mol|iu|ui|kat|g|l|m|u)\b/giu;
const CYRILLIC_RE = /\p{Script=Cyrillic}/u;
const MIXED_LATIN_GREEK_RE = /\p{Script=Latin}\p{M}*\p{Script=Greek}|\p{Script=Greek}\p{M}*\p{Script=Latin}/u;

// Mẫu số lượng + đơn vị liều thuốc (bỏ qua đơn vị nồng độ xét nghiệm như mg/dL, g/L)
const DOSE_AMOUNT_UNIT_RE =
  /(?:\b\d+(?:[.,/]\d+)?|\b(?:mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi|nua)\b)\s*(?:mg(?!\s*\/\s*d?l\b)|mcg|ug|g(?!\s*\/\s*d?l\b)|ml|vien|ong|goi|ui|iu)\b/;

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

function isDrugToken(word) {
  if (!word) return false;
  if (COMMON_DRUG_NAMES.has(word)) return true;
  return word.length >= 6 && DRUG_SUFFIXES.some((suffix) => word.endsWith(suffix));
}

// Chặn dòng có tên thuốc (theo COMMON_DRUG_NAMES / DRUG_SUFFIXES) đi kèm số + đơn vị liều
export function hasDrugWithDose(normText) {
  if (!normText || !DOSE_AMOUNT_UNIT_RE.test(normText)) return false;
  const words = normText.match(/[a-z]+/g);
  return Boolean(words && words.some(isDrugToken));
}

// Chặn chữ Kirin hoặc chữ Hy Lạp cài lẫn trong từ Latin để lách bộ lọc; giữ đơn vị y khoa µmol, µg, °C
export function hasMixedCyrillicOrGreek(text) {
  const raw = String(text ?? "");
  if (CYRILLIC_RE.test(raw)) return true;
  const withoutUnits = raw.replace(VALID_MICRO_UNIT_RE, " ");
  if (MIXED_LATIN_GREEK_RE.test(withoutUnits)) return true;
  const nfkcWithoutUnits = withoutUnits.normalize("NFKC").replace(VALID_MICRO_UNIT_RE, " ");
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

function stripBulletAndSource(text) {
  return String(text ?? "").trim().replace(LEADING_BULLET_RE, "").replace(SOURCE_TAG_ANY_RE, "").trim();
}

function isUnsafeClinicalBody(cleanedBody) {
  if (!cleanedBody) return false;
  const norm = normalizeNoAccent(cleanedBody);
  if (!norm) return false;
  return YBS_CONCLUSION_RE.test(norm) || hasDrugWithDose(norm) || containsUnauthorisedDiagnosisOrRx(cleanedBody);
}

// Lọc một dòng văn bản (đã chuẩn hóa NFC): che PII theo dòng rồi soát an toàn trên bản sao NFKC
export function filterSingleLine(line, blockKey = "") {
  if (hasMixedCyrillicOrGreek(line)) return null;
  if (blockKey && matchesWordBucketHeading(line, blockKey)) return null;

  const masked = maskResidualPii(line);
  const nfkc = unifyDigitDashes(masked.normalize("NFKC"));
  if (maskResidualPii(nfkc) !== nfkc) return null;

  const cleaned = stripBulletAndSource(nfkc);
  if (isUnsafeClinicalBody(cleaned)) return null;
  if (cleaned && isStrangeUppercaseHeading(nfkc, cleaned)) return null;
  return masked;
}

// Soát cặp dòng liền nhau đã ghép (cả nối sát và nối cách) để chặn tách từ khóa cấm qua 2 dòng
export function isJoinedPairBlocked(lineA, lineB) {
  const bodyA = stripBulletAndSource(lineA);
  const bodyB = stripBulletAndSource(lineB);
  if (!bodyA || !bodyB) return false;

  for (const joined of [`${bodyA} ${bodyB}`, `${bodyA}${bodyB}`]) {
    const nfkc = unifyDigitDashes(joined.normalize("NFKC"));
    if (maskResidualPii(nfkc) !== nfkc) return true;
    if (isMajorHeadingLike(nfkc.trim())) return true;
    if (isUnsafeClinicalBody(nfkc)) return true;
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
