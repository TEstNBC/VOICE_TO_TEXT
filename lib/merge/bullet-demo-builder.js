// Dựng dòng gạch đầu dòng cho khối xét nghiệm và bản nháp Demo (không gọi AI); tách khỏi bullet-sanitizer.js để file gọn.

import { formatLabFlagLabel } from "../draft-merger.js";
import { MERGE_SOURCE_KEYS } from "./constants.js";
import { maskResidualPii } from "./pii-and-rx-guard.js";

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

// Định dạng các dòng triệu chứng bác sĩ đã tích giữ thành gạch đầu dòng [Nguồn: ghi âm] (không cắt câu, che PII)
export function formatKeptSymptomBullets(keptSymptoms = []) {
  if (!Array.isArray(keptSymptoms)) return [];
  return keptSymptoms
    .map((line) =>
      maskResidualPii(String(line ?? ""))
        .replace(/[\r\n\t]+/g, " ")
        .replace(/^[-*•]\s+/, "")
        .replace(/\[Nguồn:[^\]]*\]/gi, "")
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter(Boolean)
    .map((safeLine) => `- ${safeLine} [Nguồn: ${MERGE_SOURCE_KEYS.SPEECH}]`);
}

// Dựng bản nháp gạch đầu dòng ở chế độ Demo (không gọi AI ngoài), 100% dòng đều có nhãn [Nguồn: ...]
export function buildDemoMergedBullets({
  speechText = "",
  handwritingText = "",
  computedLabs = [],
  doctorNote = "",
  keptSymptoms = null,
} = {}) {
  const sections = [];
  let bulletCount = 0;
  const speechBullets = Array.isArray(keptSymptoms)
    ? formatKeptSymptomBullets(keptSymptoms)
    : splitTextToBullets(speechText, MERGE_SOURCE_KEYS.SPEECH);

  const groups = [
    ["LỜI TRAO ĐỔI", speechBullets],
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
