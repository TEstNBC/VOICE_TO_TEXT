// Bộ phân tích JSON phản hồi từ AI cho bảng chỉ số xét nghiệm, chỉ giữ 4 trường chuẩn và loại bỏ mọi trường thừa.
// Xuất parseAiLabJson(rawText); không bao giờ throw và cắt tối đa LAB_MAX_ROWS dòng.

import {
  LAB_MAX_NAME_LEN,
  LAB_MAX_REF_LEN,
  LAB_MAX_ROWS,
  LAB_MAX_UNIT_LEN,
  LAB_MAX_VALUE_LEN,
} from "./constants.js";

const FENCED_JSON_PATTERN = /```(?:json)?\s*([\s\S]*?)```/gi;
const CONTROL_CHARS_PATTERN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const LINE_BREAK_TAB_PATTERN = /[\r\n\t]+/g;

// Làm sạch chuỗi trường dữ liệu: chỉ nhận string/number hữu hạn, xóa ký tự điều khiển và cắt độ dài tối đa nếu có
function sanitizeLabField(rawValue, maxLength) {
  if (typeof rawValue !== "string" && typeof rawValue !== "number") {
    return "";
  }
  if (typeof rawValue === "number" && !Number.isFinite(rawValue)) {
    return "";
  }

  const cleaned = String(rawValue)
    .replace(CONTROL_CHARS_PATTERN, "")
    .replace(LINE_BREAK_TAB_PATTERN, " ")
    .trim();

  return typeof maxLength === "number"
    ? cleaned.slice(0, maxLength).trim()
    : cleaned;
}

// Chuẩn hóa mảng JSON đã parse thành danh sách dòng chỉ số hợp lệ (tối đa LAB_MAX_ROWS dòng)
function normalizeLabEntries(parsedArray) {
  if (!Array.isArray(parsedArray)) {
    return [];
  }

  const items = [];
  for (const entry of parsedArray) {
    if (items.length >= LAB_MAX_ROWS) {
      break;
    }
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      continue;
    }

    const rawName = sanitizeLabField(entry.name);
    const value = sanitizeLabField(entry.value, LAB_MAX_VALUE_LEN);
    if (!rawName || !value) {
      continue;
    }

    // Ghép tên nhóm/hệ thống (nếu có) trước khi cắt theo LAB_MAX_NAME_LEN nhưng vẫn giữ đúng 4 trường chuẩn
    const sysPrefix =
      sanitizeLabField(entry.system) || sanitizeLabField(entry.category);
    const combinedName =
      sysPrefix && !rawName.toLowerCase().startsWith(sysPrefix.toLowerCase())
        ? `${sysPrefix} · ${rawName}`
        : rawName;
    const name = sanitizeLabField(combinedName, LAB_MAX_NAME_LEN);
    if (!name) {
      continue;
    }

    const unit = sanitizeLabField(entry.unit, LAB_MAX_UNIT_LEN);
    const reference = sanitizeLabField(entry.reference, LAB_MAX_REF_LEN);

    // Chỉ giữ đúng 4 trường gốc, loại sạch mọi trường flag/nhận xét do AI tự thêm
    items.push({ name, value, unit, reference });
  }

  return items;
}

// Tìm vị trí dấu ] đóng tương ứng với dấu [ tại startIndex, bỏ qua ngoặc nằm trong chuỗi JSON "..."
export function findMatchingBracketIndex(text, startIndex) {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIndex; i < text.length; i += 1) {
    const ch = text[i];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === "[") {
      depth += 1;
    } else if (ch === "]") {
      depth -= 1;
      if (depth === 0) {
        return i;
      }
    }
  }

  return -1;
}

// Quét lần lượt từng cặp ngoặc vuông cân bằng [...] trong văn bản, trả về mảng đầu tiên có >= 1 dòng chỉ số hợp lệ
function extractValidLabItemsFromText(text) {
  if (typeof text !== "string" || !text) {
    return [];
  }

  let searchFrom = 0;
  while (searchFrom < text.length) {
    const startIndex = text.indexOf("[", searchFrom);
    if (startIndex === -1) {
      break;
    }

    const endIndex = findMatchingBracketIndex(text, startIndex);
    if (endIndex !== -1) {
      try {
        const parsed = JSON.parse(text.slice(startIndex, endIndex + 1));
        const items = normalizeLabEntries(parsed);
        if (items.length > 0) {
          return items;
        }
      } catch {
        // Bỏ qua cặp ngoặc không phải JSON hợp lệ (ví dụ "[trang 1]") để quét tiếp
      }
    }

    searchFrom = startIndex + 1;
  }

  return [];
}

// Phân tích phản hồi văn bản của AI thành mảng chuẩn hóa gồm tối đa LAB_MAX_ROWS dòng { name, value, unit, reference }
export function parseAiLabJson(rawText) {
  if (typeof rawText !== "string" || !rawText.trim()) {
    return [];
  }

  const trimmed = rawText.trim();

  // Duyệt qua tất cả các khối code fence ```...``` trước khi quét toàn bộ văn bản
  for (const match of trimmed.matchAll(FENCED_JSON_PATTERN)) {
    const fencedItems = extractValidLabItemsFromText(match[1]);
    if (fencedItems.length > 0) {
      return fencedItems;
    }
  }

  return extractValidLabItemsFromText(trimmed);
}
