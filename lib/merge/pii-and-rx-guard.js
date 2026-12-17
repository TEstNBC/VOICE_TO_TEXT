// Bộ lọc che thông tin định danh (PII) và chặn AI tự chẩn đoán bệnh hoặc kê toa/liều thuốc mới.
// Xuất normalizeNoAccent, maskResidualPii, isBlockedSectionHeading và containsUnauthorisedDiagnosisOrRx.

import { MERGE_SOURCE_KEYS } from "./constants.js";

const MASKED_PII_TOKEN = "[đã ẩn thông tin định danh]";

const CCCD_PATTERN = /(?<!\d)\d{12}(?!\d)/g;
// SĐT di động VN: sau 0 hoặc +84 phải có 2 chữ số đầu mạng [35789]\d theo nhóm chuẩn (không chạm ngày giờ lâm sàng)
const VN_MOBILE_PHONE_PATTERN =
  /(?<!\d)(?:\+84[\s.-]?|0)[35789]\d(?:\d{7}|[\s.-]\d{3}[\s.-]\d{4}|\d[\s.-]\d{3}[\s.-]\d{3}|\d[\s.-]\d{2}[\s.-]\d{2}[\s.-]\d{2})(?!\d)/g;
// SĐT cố định VN: mã vùng 02x / +84 2x kèm 8–9 chữ số theo nhóm chuẩn
const VN_LANDLINE_PHONE_PATTERN =
  /(?<!\d)(?:\+84[\s.-]?|0)2\d(?:\d{8,9}|[\s.-]\d{4}[\s.-]\d{4}|\d[\s.-]\d{3,4}[\s.-]\d{4})(?!\d)/g;
// Nhãn định danh dừng ở dấu chấm/phẩy/chấm phẩy/chấm than/gạch nối để không nuốt câu lâm sàng phía sau
const LABELED_PII_PATTERN =
  /(?:Họ\s*(?:và\s*)?tên|Tên\s*bệnh\s*nhân|SĐT|Số\s*điện\s*thoại|Địa\s*chỉ)\s*:\s*[^\n,;.!|—–]+/gi;

// Nhãn kết luận chẩn đoán hoặc kê toa mở đầu dòng (đã bỏ dấu tiếng Việt)
const LEADING_CONCLUSION_PATTERN =
  /^(chan\s*doan|chuan\s*doan|ket\s*luan|theo\s*doi|nghi\s*ngo|nghi\s*nhieu|kha\s*nang\s*cao|ke\s*(?:don|toa)|(?:don|toa)\s*thuoc|phac\s*do|huong\s*(?:dieu\s*tri|xu\s*tri)|chi\s*dinh|de\s*xuat)\b/;

// Cụm kết luận chẩn đoán hoặc chỉ định thuốc nằm giữa câu (đã bỏ dấu tiếng Việt)
const INLINE_DIAGNOSIS_RX_PATTERN =
  /\b(?:chan\s*doan|chuan\s*doan|ket\s*luan(?:\s*benh|\s*[:-])|theo\s*doi\s*[:-]|nghi\s*ngo\s+(?:mac|bi|benh|viem|nhiem|lao|suy|ung)|nghi\s*nhieu\s*den|kha\s*nang\s*cao\s*(?:mac|bi)|ke\s*(?:don|toa)|(?:don|toa)\s*thuoc|phac\s*do|(?:de\s*xuat|chi\s*dinh|khuyen\s*nghi|nen)\s*(?:dung|uong|thuoc|dieu\s*tri)|huong\s*(?:dieu\s*tri|xu\s*tri))\b/g;

// Mẫu liều kê đơn thuốc mới (đã bỏ dấu tiếng Việt)
const DOSAGE_RX_PATTERN =
  /(?:\b(?:uong|tiem|nho|boi)\b[^.\n]{0,40}?\b\d+(?:[.,]\d+)?\s*(?:vien|ong|goi|ml)\s*(?:[/x×]\s*\d*\s*(?:ngay|lan)|moi\s*ngay)|\bngay\s+(?:uong|tiem)\s+\d+(?:[.,]\d+)?\s*(?:vien|ong|goi|ml)\b)/g;

const DOSAGE_QTY_PATTERN = /\b\d+(?:[.,]\d+)?\s*(?:vien|ong|goi|ml)\b/g;

// Ngữ cảnh phủ định (cùng vế) và tiền sử tự khai của bệnh nhân (cùng câu)
const NEGATION_CONTEXT_PATTERN = /\b(?:khong|chua)\b/;
const HISTORY_CONTEXT_PATTERN =
  /\b(?:tien\s*su|tuyen\s*truoc|truoc\s*day|ho\s*so\s*cu|thuoc\s*cu|dang\s*dung|dang\s*uong|tu\s*mua|tai\s*nha|o\s*nha|quen\s*mang)\b/;

// Từ khóa cấm xuất hiện trong tiêu đề mục in hoa
const BLOCKED_HEADING_PATTERN =
  /\b(?:chan\s*doan|chuan\s*doan|ket\s*luan|ke\s*(?:don|toa)|(?:don|toa)\s*thuoc|phac\s*do|dieu\s*tri|xu\s*tri|chi\s*dinh|de\s*xuat|nghi\s*ngo|ho\s*(?:va\s*)?ten|benh\s*nhan|so\s*dien\s*thoai|sdt|dia\s*chi|cccd)\b/;

// Chuẩn hóa bỏ dấu tiếng Việt, chuyển chữ thường và gom khoảng trắng về 1 dấu cách
export function normalizeNoAccent(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// Che CCCD 12 số và SĐT VN trước rồi che nhãn họ tên/SĐT/địa chỉ, giữ nguyên ngày giờ lâm sàng và sinh hiệu
export function maskResidualPii(text) {
  if (typeof text !== "string" || !text) return "";
  return text
    .replace(CCCD_PATTERN, MASKED_PII_TOKEN)
    .replace(VN_MOBILE_PHONE_PATTERN, MASKED_PII_TOKEN)
    .replace(VN_LANDLINE_PHONE_PATTERN, MASKED_PII_TOKEN)
    .replace(LABELED_PII_PATTERN, MASKED_PII_TOKEN);
}

// Tách đoạn câu/vế quanh vị trí khớp để tránh từ phủ định ở câu trước làm lọt chẩn đoán ở câu sau
function getSurroundingSegment(text, index, separatorRegex) {
  let start = 0;
  let end = text.length;
  for (let i = index - 1; i >= 0; i -= 1) {
    if (separatorRegex.test(text[i])) {
      start = i + 1;
      break;
    }
  }
  for (let i = index; i < text.length; i += 1) {
    if (separatorRegex.test(text[i])) {
      end = i;
      break;
    }
  }
  return text.slice(start, end);
}

// Kiểm tra các số liều thuốc (ví dụ "1 vien") có thật sự nằm trong dữ liệu nguồn đầu vào hay không
function dosageQuantitiesPresentInInput(matchText, rawInputNorm) {
  if (!rawInputNorm) return false;
  const normInput = rawInputNorm.replace(/(\d),(\d)/g, "$1.$2");
  const normMatch = matchText.replace(/(\d),(\d)/g, "$1.$2");
  const quantities = normMatch.match(DOSAGE_QTY_PATTERN);
  if (!quantities || quantities.length === 0) return false;
  return quantities.every((qty) => normInput.includes(qty));
}

// Phát hiện AI tự chẩn đoán bệnh hoặc kê toa/liều thuốc mới; chặn lách qua câu phủ định nhưng giữ tiền sử bệnh nhân
export function containsUnauthorisedDiagnosisOrRx(bulletContent, options = {}) {
  const opts =
    typeof options === "string"
      ? { rawCombinedInput: options, doctorNote: "", validSources: [] }
      : (options ?? {});
  const doctorNoteNorm = normalizeNoAccent(opts.doctorNote);
  const rawInputNorm = normalizeNoAccent(opts.rawCombinedInput || opts.doctorNote);
  const hasDoctorSource =
    Array.isArray(opts.validSources) &&
    opts.validSources.includes(MERGE_SOURCE_KEYS.DOCTOR);

  const normContent = normalizeNoAccent(bulletContent);
  if (!normContent) return false;

  // Nhãn kết luận mở đầu dòng: luôn chặn, trừ khi có nguồn bác sĩ và nội dung sau nhãn thật sự nằm trong doctorNote
  const leadingMatch = normContent.match(LEADING_CONCLUSION_PATTERN);
  if (leadingMatch) {
    const labelNorm = leadingMatch[1];
    const afterLabel = normContent
      .slice(leadingMatch[0].length)
      .replace(/^[:\s-]+/, "")
      .replace(/[.!?]+$/, "")
      .trim();
    const allowedByDoctor =
      hasDoctorSource &&
      Boolean(afterLabel) &&
      doctorNoteNorm.includes(labelNorm) &&
      doctorNoteNorm.includes(afterLabel);
    if (!allowedByDoctor) return true;
  }

  const checks = [
    { pattern: INLINE_DIAGNOSIS_RX_PATTERN, isDosage: false },
    { pattern: DOSAGE_RX_PATTERN, isDosage: true },
  ];

  for (const { pattern, isDosage } of checks) {
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(normContent)) !== null) {
      const matchedPhrase = match[0].trim();
      if (!matchedPhrase) continue;

      if (hasDoctorSource && doctorNoteNorm.includes(matchedPhrase)) {
        continue;
      }

      const sentenceSeg = getSurroundingSegment(normContent, match.index, /[.!?;]/);
      const clauseSeg = getSurroundingSegment(normContent, match.index, /[.!?;,]/);
      const hasNegationOrHistory =
        NEGATION_CONTEXT_PATTERN.test(clauseSeg) ||
        HISTORY_CONTEXT_PATTERN.test(sentenceSeg);

      if (hasNegationOrHistory) {
        if (!isDosage || dosageQuantitiesPresentInInput(matchedPhrase, rawInputNorm)) {
          continue;
        }
      }

      return true;
    }
  }

  return false;
}

// Kiểm tra tiêu đề mục in hoa có chứa dấu ':' hoặc từ khóa chẩn đoán/kê đơn/định danh bị cấm hay không
export function isBlockedSectionHeading(headingText) {
  const raw = String(headingText ?? "");
  if (raw.includes(":")) return true;
  const norm = normalizeNoAccent(raw);
  if (!norm) return true;
  return BLOCKED_HEADING_PATTERN.test(norm) || containsUnauthorisedDiagnosisOrRx(raw);
}
