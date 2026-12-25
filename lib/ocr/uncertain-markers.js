// Bóc tách các thẻ chữ viết tay chưa chắc chắn ([... ?], [không rõ...]) kèm vị trí và nhãn ngữ cảnh ngắn gọn.
// Dùng để hiển thị danh sách bấm nhảy nhanh tới sửa trong ô văn bản chữ viết tay.

import { maskResidualPii } from "../merge/pii-and-rx-guard.js";
import { isKnownLabel } from "./uncertain-known-labels.js";
import { nearestLabel } from "./uncertain-label.js";

const BRACKET_TAG_RE = /\[[^\[\]\r\n]{1,80}\]/g;
const PAGE_RE = /^---\s*(TRANG\s+\d+)\s*---$/i;
const FILE_RE = /^===\s*(Tệp\s+\d+)\s*===$/i;
const SECTION_RE = /^(CHUẨN\s+[IVX1-4]+)\b/i;
const MAX_LABEL_LEN = 42;

// Kiểm tra nội dung trong ngoặc vuông có phải thẻ chưa chắc (bỏ qua thẻ hệ thống)
function isUncertainTag(inner) {
  const t = inner.trim();
  if (!t) return false;
  if (t.toLowerCase() === "đã ẩn thông tin định danh" || /^nguồn\s*:/i.test(t) || /^người nói(?:\s|:|$)/i.test(t)) return false;
  return /không\s+rõ/i.test(t) || t.endsWith("?");
}

// Lấy nhãn gần thẻ nhất; không có thì lấy nhãn đầu dòng trước dấu : hoặc |. Chỉ giữ nhãn đã biết, chữ lạ trả rỗng
function extractLineLabel(rawLine, matchIndex) {
  const prefixNoBrackets = rawLine.slice(0, matchIndex).replace(/\[[^\[\]\r\n]*\]/g, "");
  const colonIdx = prefixNoBrackets.indexOf(":");
  const pipeIdx = prefixNoBrackets.indexOf("|");
  const sepIdx = colonIdx >= 0 && pipeIdx >= 0 ? Math.min(colonIdx, pipeIdx) : Math.max(colonIdx, pipeIdx);
  const near = nearestLabel(prefixNoBrackets);
  if (!near && sepIdx <= 0) return "";
  const rawLabel = (near || prefixNoBrackets.slice(0, sepIdx)).replace(/\(viết tay\)/gi, "").replace(/^[-*•]\s*/, "").trim();
  // Đoạn quá dài không thể là nhãn đã biết: bỏ sớm, khỏi chạy bộ che PII
  if (rawLabel.length > 60) return "";
  const safe = maskResidualPii(rawLabel).replace(/\[đã ẩn thông tin định danh\]/gi, "").replace(/\s+/g, " ").trim();
  // Nhãn đã ghép "tay · chỉ số" thì từng phần đều phải nằm trong danh sách cho phép
  return safe && Array.from(safe).length <= 32 && safe.split(" · ").every(isKnownLabel) ? safe : "";
}

// Ghép tiêu đề gần nhất + nhãn đầu dòng (tối đa 42 ký tự theo Array.from), fallback về "Dòng N"
function buildContextLabel(pageHeader, sectionHeader, lineLabel, lineNumber) {
  const heads = [pageHeader, sectionHeader].filter(Boolean);
  const cleanLine = lineLabel && sectionHeader && lineLabel.toLowerCase() === sectionHeader.toLowerCase() ? "" : lineLabel;
  let label = "";
  if (cleanLine) {
    const full = [...heads, cleanLine].join(" · ");
    const compact = [sectionHeader || pageHeader, cleanLine].filter(Boolean).join(" · ");
    label = Array.from(full).length <= MAX_LABEL_LEN ? full : Array.from(compact).length <= MAX_LABEL_LEN ? compact : cleanLine;
  } else {
    label = heads.length > 0 ? [...heads, `Dòng ${lineNumber}`].join(" · ") : `Dòng ${lineNumber}`;
  }
  const chars = Array.from(label);
  return chars.length > MAX_LABEL_LEN ? `${chars.slice(0, MAX_LABEL_LEN - 1).join("").trimEnd()}…` : label;
}

// Quét văn bản OCR và trả danh sách thẻ cần bác sĩ rà soát theo thứ tự xuất hiện
export function extractUncertainOcrItems(text) {
  if (typeof text !== "string" || !text) return [];
  const items = [];
  const lines = text.split("\n");
  let offset = 0, pageHeader = "", sectionHeader = "";
  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i].replace(/\r$/, "");
    const trimmed = rawLine.trim();
    const pageMatch = trimmed.match(PAGE_RE);
    const fileMatch = trimmed.match(FILE_RE);
    const sectionMatch = trimmed.match(SECTION_RE);
    if (pageMatch) { pageHeader = `Trang ${pageMatch[1].trim().split(/\s+/).slice(1).join(" ")}`; sectionHeader = ""; }
    else if (fileMatch) { pageHeader = `Tệp ${fileMatch[1].trim().split(/\s+/).slice(1).join(" ")}`; sectionHeader = ""; }
    else if (sectionMatch) { sectionHeader = `Chuẩn ${sectionMatch[1].trim().split(/\s+/).slice(1).join(" ").toUpperCase()}`; }
    for (const match of rawLine.matchAll(BRACKET_TAG_RE)) {
      const marker = match[0];
      if (!isUncertainTag(marker.slice(1, -1))) continue;
      const startIndex = offset + match.index;
      items.push({ id: `uncertain_${startIndex}`, marker, startIndex, endIndex: startIndex + marker.length, lineNumber: i + 1, contextLabel: buildContextLabel(pageHeader, sectionHeader, extractLineLabel(rawLine, match.index), i + 1) });
    }
    offset += lines[i].length + 1;
  }
  return items;
}
