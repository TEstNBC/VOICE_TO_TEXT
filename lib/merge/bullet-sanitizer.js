// Hậu kiểm đầu ra AI và dựng bản nháp Demo cho chức năng gộp hồ sơ: bắt buộc gắn nguồn từng dòng, cấm chẩn đoán/kê thuốc, che PII.
// Xuất maskResidualPii, containsUnauthorisedDiagnosisOrRx, formatLabBulletLines, sanitizeAndValidateMergedBullets, buildDemoMergedBullets.

import { formatLabFlagLabel } from "../draft-merger.js";
import { ALLOWED_SOURCE_LABELS, MERGE_SOURCE_KEYS } from "./constants.js";
import {
  containsUnauthorisedDiagnosisOrRx,
  isBlockedSectionHeading,
  maskResidualPii,
  normalizeNoAccent,
} from "./pii-and-rx-guard.js";

export { containsUnauthorisedDiagnosisOrRx, maskResidualPii };

const ALLOWED_SOURCE_SET = new Set(ALLOWED_SOURCE_LABELS);
const BULLET_PREFIX_PATTERN = /^[-*•]\s+/;
const BULLET_WITH_SOURCE_PATTERN = /^[-*•]\s+(.+?)\s*\[Nguồn:\s*([^\]]+)\]\s*$/i;
const INLINE_SOURCE_TAG_PATTERN = /\[Nguồn:/i;

// Định dạng danh sách chỉ số xét nghiệm đã tính cờ ở server thành các dòng gạch đầu dòng [Nguồn: xét nghiệm]
export function formatLabBulletLines(computedLabs = []) {
  if (!Array.isArray(computedLabs)) return [];
  return computedLabs
    .filter((item) => item && item.name && item.value)
    .map((item) => {
      const unitPart = item.unit ? ` ${item.unit}` : "";
      const refPart = item.reference ? ` (tham chiếu ${item.reference})` : "";
      const flagLabel = formatLabFlagLabel(item.flag);
      const rawMetric = `${item.name}: ${item.value}${unitPart}${refPart} — ${flagLabel}`;
      const safeMetric = maskResidualPii(rawMetric).replace(/[\r\n]+/g, " ").trim();
      return `- ${safeMetric} [Nguồn: ${MERGE_SOURCE_KEYS.LAB}]`;
    });
}

// Kiểm tra dòng AI trả về có bám dữ liệu nguồn thật: dòng đủ dài phải có ít nhất nửa số từ (>= 3 ký tự) trong đầu vào, và không được có tên dài lạ
function isGroundedInInput(content, rawInput) {
  const inputNorm = normalizeNoAccent(rawInput);
  if (!inputNorm) return true;
  const words = normalizeNoAccent(content)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3);
  // Từ dài (>= 8 ký tự, thường là tên thuốc/bệnh) mà đầu vào không có thì coi là AI bịa
  if (words.some((word) => word.length >= 8 && !inputNorm.includes(word))) return false;
  if (words.length < 4) return true;
  const found = words.filter((word) => inputNorm.includes(word)).length;
  return found / words.length >= 0.5;
}

// Tách và kiểm tra danh sách nguồn bên trong [Nguồn: ...]; chặn nguồn lạ, nguồn trống và mọi dòng AI chứa "xét nghiệm"
function parseAndValidateSources(rawSources, activeSources) {
  const parts = String(rawSources ?? "")
    .split(/[,;]/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  if (parts.length === 0) return null;

  const unique = [];
  for (const src of parts) {
    if (!ALLOWED_SOURCE_SET.has(src)) return null;
    if (!activeSources?.has?.(src)) return null;
    if (!unique.includes(src)) unique.push(src);
  }

  // Khối xét nghiệm luôn do server tự ghép chuẩn nên chặn mọi dòng AI gắn nguồn "xét nghiệm" (kể cả nhãn ghép)
  return unique.includes(MERGE_SOURCE_KEYS.LAB) ? null : unique;
}

// Nhận diện tiêu đề mục in hoa trung tính (cấm dấu ':', cấm từ khóa chẩn đoán/kê đơn/PII và luôn che PII)
function parseSectionHeading(trimmedLine) {
  if (!trimmedLine || BULLET_PREFIX_PATTERN.test(trimmedLine)) return "";
  if (INLINE_SOURCE_TAG_PATTERN.test(trimmedLine) || trimmedLine.includes(":")) return "";

  const clean = trimmedLine.replace(/^#+\s*/, "").replace(/\*\*/g, "").trim();
  if (!clean || clean.length > 80 || !/\p{L}/u.test(clean)) return "";
  if (clean !== clean.toUpperCase()) return "";
  if (isBlockedSectionHeading(clean)) return "";

  return maskResidualPii(clean).trim();
}

// Lọc từng dòng AI trả về: giữ dòng có [Nguồn: ...] khớp đầu vào, bỏ câu tự chẩn đoán/kê thuốc, rồi ghép bảng xét nghiệm chuẩn
export function sanitizeAndValidateMergedBullets({
  aiText,
  activeSources,
  computedLabs = [],
  rawCombinedInput = "",
  doctorNote,
} = {}) {
  const effectiveDoctorNote =
    doctorNote !== undefined
      ? doctorNote
      : activeSources?.has?.(MERGE_SOURCE_KEYS.DOCTOR) &&
          !activeSources?.has?.(MERGE_SOURCE_KEYS.SPEECH) &&
          !activeSources?.has?.(MERGE_SOURCE_KEYS.HANDWRITING)
        ? rawCombinedInput
        : "";

  const lines = String(aiText ?? "").split(/\r?\n/);
  const outputLines = [];
  let pendingHeading = "";
  let textBulletCount = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (BULLET_PREFIX_PATTERN.test(trimmed)) {
      const match = trimmed.match(BULLET_WITH_SOURCE_PATTERN);
      if (!match) continue;

      const rawContent = match[1].trim();
      if (!rawContent || INLINE_SOURCE_TAG_PATTERN.test(rawContent)) continue;

      const validSources = parseAndValidateSources(match[2], activeSources);
      if (!validSources) continue;

      // Dòng gắn nguồn "bác sĩ" phải bám ghi chú bác sĩ; các dòng khác phải bám toàn bộ dữ liệu đầu vào
      const groundingInput = validSources.length === 1 && validSources[0] === MERGE_SOURCE_KEYS.DOCTOR
        ? effectiveDoctorNote
        : rawCombinedInput;
      if (!isGroundedInInput(rawContent, groundingInput)) continue;

      const isBlockedRx = containsUnauthorisedDiagnosisOrRx(rawContent, {
        doctorNote: effectiveDoctorNote,
        validSources,
        rawCombinedInput,
      });
      if (isBlockedRx) continue;

      const maskedContent = maskResidualPii(rawContent).trim();
      if (!maskedContent) continue;

      if (pendingHeading) {
        if (outputLines.length > 0) outputLines.push("");
        outputLines.push(pendingHeading);
        pendingHeading = "";
      }

      outputLines.push(`- ${maskedContent} [Nguồn: ${validSources.join(", ")}]`);
      textBulletCount += 1;
      continue;
    }

    const heading = parseSectionHeading(trimmed);
    if (heading) pendingHeading = heading;
  }

  const labLines = formatLabBulletLines(computedLabs);
  if (labLines.length > 0) {
    if (outputLines.length > 0) outputLines.push("");
    outputLines.push("KẾT QUẢ XÉT NGHIỆM ĐỐI CHIẾU");
    outputLines.push(...labLines);
  }

  return { draft: outputLines.join("\n"), bulletCount: textBulletCount + labLines.length, textBulletCount };
}

// Tách văn bản thành các câu/dòng có nghĩa để dựng gạch đầu dòng ở chế độ Demo
function splitTextToBullets(text, sourceLabel) {
  const rawLines = String(text ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^[-*•](?:\s+|$)/, "").trim())
    .filter(Boolean);

  const bullets = [];
  for (const line of rawLines) {
    const sentences = line
      .split(/(?<=[.!?])\s+(?=[\p{Lu}\p{N}])/u)
      .map((part) => maskResidualPii(part).trim())
      .filter(Boolean);
    for (const sentence of sentences) {
      bullets.push(`- ${sentence} [Nguồn: ${sourceLabel}]`);
    }
  }
  return bullets;
}

// Dựng bản nháp gạch đầu dòng ở chế độ Demo (không gọi AI ngoài), 100% dòng đều có nhãn [Nguồn: ...]
export function buildDemoMergedBullets({ speechText = "", handwritingText = "", computedLabs = [], doctorNote = "" } = {}) {
  const sections = [];
  let bulletCount = 0;

  const groups = [
    ["LỜI TRAO ĐỔI", splitTextToBullets(speechText, MERGE_SOURCE_KEYS.SPEECH)],
    ["GHI CHÚ VIẾT TAY", splitTextToBullets(handwritingText, MERGE_SOURCE_KEYS.HANDWRITING)],
    ["KẾT QUẢ XÉT NGHIỆM ĐỐI CHIẾU", formatLabBulletLines(computedLabs)],
    ["GHI CHÚ BÁC SĨ", splitTextToBullets(doctorNote, MERGE_SOURCE_KEYS.DOCTOR)],
  ];
  for (const [heading, bullets] of groups) {
    if (bullets.length > 0) {
      sections.push([heading, ...bullets].join("\n"));
      bulletCount += bullets.length;
    }
  }
  return { draft: sections.join("\n\n"), bulletCount };
}
