// Mẫu chặn thuốc kèm liều và chẩn đoán RIÊNG cho bản nháp Claude (chặt hơn bộ chặn dùng chung lib/merge).
// KHÔNG đưa các mẫu này vào lib/merge/pii-guard-patterns.js: AI gộp, A5, symptom-check dùng bộ chung và cần giữ tiền sử.
// Mọi hàm nhận văn bản đã bỏ dấu, chữ thường (normalizeNoAccent).

import { COMMON_DRUG_NAMES, DRUG_SUFFIXES } from "../merge/bare-drug-order.js";

// Đơn vị liều thuốc; bỏ qua nồng độ xét nghiệm (mg/dL, g/L) và "U/L" (ALT 40 U/L)
const DOSE_UNIT = "(?:mg(?!\\s*\\/\\s*d?l\\b)|mcg|ug|g(?!\\s*\\/\\s*d?l\\b)|ml|vien|ong|goi|ui|iu|don\\s*vi|u(?!\\s*\\/))";
const NUMBER_WORD = "(?:mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi|nua)";

// Số + đơn vị liều: dùng (?<!\d) thay \b trước chữ số để bắt cả "amlodipine5mg" mà không chậm bậc hai trên chuỗi số dài
const DOSE_AMOUNT_UNIT_RE = new RegExp(`(?:(?<!\\d)\\d+(?:[.,/]\\d+)?|\\b${NUMBER_WORD})\\s*${DOSE_UNIT}\\b`);

// Tần suất dùng thuốc: "ngày 2 lần", "2 lần/ngày", "sáng 1 lần", "mỗi 8 giờ"
const DOSE_FREQUENCY_RE = new RegExp(
  `\\bngay\\s*(?:\\d+|${NUMBER_WORD})\\s*lan\\b|(?:(?<!\\d)\\d+|\\b${NUMBER_WORD})\\s*lan\\s*(?:\\/|moi|mot|1)?\\s*ngay\\b|` +
    `\\b(?:sang|trua|chieu|toi|moi)\\s*(?:\\d+|${NUMBER_WORD}\\b)`,
);

// Tên bệnh thường gặp dùng cho cụm tự kết luận chẩn đoán
export const DISEASE_NAMES =
  "tang\\s*huyet\\s*ap|cao\\s*huyet\\s*ap|ha\\s*huyet\\s*ap|dai\\s*thao\\s*duong|tieu\\s*duong|" +
  "roi\\s*loan\\s*(?:lipid|mo\\s*mau|tien\\s*dinh|nhip|lo\\s*au)|nhiem\\s*(?:trung|khuan)|" +
  "thoai\\s*hoa|trao\\s*nguoc|soi\\s*(?:than|mat|nieu)|viem|lao|suy|ung\\s*thu|nhoi\\s*mau|" +
  "dot\\s*quy|hen(?:\\s*phe\\s*quan|\\s*suyen)?|thuong\\s*han|sot\\s*xuat\\s*huyet|covid|gout|thieu\\s*mau|" +
  "pneumonia|hypertension|diabetes";

// Nhãn chẩn đoán/kê thuốc ở đầu dòng hoặc ngay sau dấu ngắt câu (không bắt "Dị ứng thuốc:", "Tiền sử bệnh:")
const LABEL_RE =
  /(?:^|[;,.|]\s*)(?:[-*•–—]\s*)?(thuoc|dieu\s*tri|benh(?:\s*ly)?|goi\s*y|rx|dx|diagnosis|impression|assessment|plan|an\s*tuong)(?:\s*[:=-]\s*|\s+(?=[a-z]))/g;
// Nhãn luôn mang ý chẩn đoán/kê đơn dù viết liền chữ sau (không cần dấu ':')
const STRONG_LABELS = new Set(["rx", "dx"]);
// Phần sau nhãn chỉ là phủ định ("Điều trị: chưa", "Bệnh: không rõ") thì giữ
const NEGATED_VALUE_RE = /^(?:khong|chua)\b/;

// Cụm suy đoán + tên bệnh: "có thể viêm phổi", "phù hợp với viêm phổi", "gợi ý viêm phổi"
const SPECULATIVE_DIAGNOSIS_RE = new RegExp(
  `\\b(?:co\\s*the|kha\\s*nang|nghi\\s*(?:toi|den)|phu\\s*hop\\s*voi|huong\\s*toi|goi\\s*y|an\\s*tuong)\\s+` +
    `(?:(?:la|bi|mac)\\s+)?(?:${DISEASE_NAMES})\\b`,
);

// Người bệnh "bị/mắc <bệnh>": chặn trừ khi là người thân hoặc có mốc thời gian tiền sử
const PATIENT_HAS_DISEASE_RE = new RegExp(`\\b(?:bi|mac)\\s+(?:${DISEASE_NAMES})\\b`);
const FAMILY_SUBJECT_RE = /\b(?:me|bo|cha|ong|ba|anh|chi|em|con|vo|chong|gia\s*dinh|nguoi\s*nha)\s+(?:\S+\s+)?(?:bi|mac)\b/;
const HISTORY_MARK_RE = /\b(?:tien\s*su|truoc\s*day|tu\s*nam|tu\s*\d|\d+\s*(?:nam|thang)(?:\s*nay)?|may\s*(?:nam|thang)|nhieu\s*nam)\b/;

function isDrugToken(word) {
  if (!word) return false;
  if (COMMON_DRUG_NAMES.has(word)) return true;
  return word.length >= 6 && DRUG_SUFFIXES.some((suffix) => word.endsWith(suffix));
}

// Dòng có tên thuốc đi kèm liều (số + đơn vị) hoặc tần suất dùng có số
export function hasDrugWithDose(normText) {
  if (!normText) return false;
  if (!DOSE_AMOUNT_UNIT_RE.test(normText) && !DOSE_FREQUENCY_RE.test(normText)) return false;
  const words = normText.match(/[a-z]+/g);
  return Boolean(words && words.some(isDrugToken));
}

function hasBlockedLabel(normText) {
  LABEL_RE.lastIndex = 0;
  let match;
  while ((match = LABEL_RE.exec(normText)) !== null) {
    const label = match[1].replace(/\s+/g, " ");
    const hasColon = /[:=-]/.test(match[0].slice(match[0].indexOf(match[1]) + match[1].length));
    if (!hasColon && !STRONG_LABELS.has(label)) continue;
    const rest = normText.slice(match.index + match[0].length).trim();
    if (NEGATED_VALUE_RE.test(rest)) continue;
    return true;
  }
  return false;
}

// Dòng mang ý chẩn đoán/kê thuốc theo luật riêng của nháp Claude
export function isClaudeDiagnosisOrRx(normText) {
  if (!normText) return false;
  if (hasBlockedLabel(normText) || SPECULATIVE_DIAGNOSIS_RE.test(normText)) return true;
  if (!PATIENT_HAS_DISEASE_RE.test(normText)) return false;
  // Tiền sử gia đình và tiền sử có mốc thời gian là thông tin cần giữ ở 2(a)/4(g)
  return !FAMILY_SUBJECT_RE.test(normText) && !HISTORY_MARK_RE.test(normText);
}
