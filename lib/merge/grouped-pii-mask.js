// Che PII dạng số viết tách nhóm bằng dấu cách/chấm/gạch (ví dụ "09 12 34 56 78", "CCCD 0012 0300 4567").
// Quét từng cụm số theo tuyến tính để tránh regex lùi nhiều bước và không chạm ngày giờ, huyết áp hay chỉ số xét nghiệm.

import { MASKED_PII_TOKEN } from "./pii-guard-patterns.js";

// Cụm gồm các nhóm số ngăn bởi đúng một dấu cách/chấm/gạch; không dính chữ số hoặc dấu + ở hai đầu
const GROUPED_RUN_PATTERN = /(?<![\d+])\+?\d+(?:[ .-]\d+)+(?!\d)/g;
const CCCD_GROUP_LENGTHS = new Set([2, 3, 4, 6]);
// Một số điện thoại/CCCD tối đa 12 chữ số nên chỉ cần xét cửa sổ tối đa 12 nhóm số
const MAX_WINDOW_GROUPS = 12;

function isValidWindow(groups, start, end, withPlus) {
  const windowGroups = groups.slice(start, end + 1);
  const lengths = windowGroups.map((group) => group.length);
  const digits = windowGroups.join("");
  const lengthsAtMost4 = lengths.every((length) => length >= 1 && length <= 4);

  // Số quốc tế +84: 9 số di động sau mã nước, hoặc 2x + 8 số cố định
  if (withPlus) {
    if (windowGroups[0] !== "84" || !lengthsAtMost4) return false;
    const national = digits.slice(2);
    return /^[35789]\d{8}$/.test(national) || /^2\d{9}$/.test(national);
  }

  // SĐT di động trong nước 10 số; bỏ qua dạng ngày giờ viết tách "05 12 2026 14" (nhóm 2-2-4-2)
  if (digits.length === 10) {
    if (!lengthsAtMost4 || !/^0[35789]\d{8}$/.test(digits)) return false;
    return lengths.join("-") !== "2-2-4-2";
  }
  if (digits.length === 11) return lengthsAtMost4 && /^02\d/.test(digits);
  if (digits.length === 12) {
    // CCCD viết tách nhóm đều nhau: 3-3-3-3, 4-4-4, 6-6 hoặc 2x6
    return CCCD_GROUP_LENGTHS.has(lengths[0]) && lengths.every((length) => length === lengths[0]);
  }
  return false;
}

function maskNumericRun(raw) {
  const groups = [];
  const starts = [];
  const ends = [];
  const digitPattern = /\d+/g;
  let match;
  while ((match = digitPattern.exec(raw)) !== null) {
    groups.push(match[0]);
    starts.push(match.index);
    ends.push(match.index + match[0].length);
  }

  const hasPlusAtStart = raw.startsWith("+");
  let out = "";
  let cursor = 0;
  let i = 0;
  while (i < groups.length) {
    let matchedEnd = -1;
    const furthest = Math.min(groups.length - 1, i + MAX_WINDOW_GROUPS - 1);
    for (let j = furthest; j > i; j -= 1) {
      if (isValidWindow(groups, i, j, i === 0 && hasPlusAtStart)) {
        matchedEnd = j;
        break;
      }
    }
    if (matchedEnd >= 0) {
      const startChar = i === 0 && hasPlusAtStart ? 0 : starts[i];
      out += raw.slice(cursor, startChar) + MASKED_PII_TOKEN;
      cursor = ends[matchedEnd];
      i = matchedEnd + 1;
    } else {
      i += 1;
    }
  }
  return out + raw.slice(cursor);
}

// Thay mọi đoạn SĐT/CCCD tách nhóm đủ điều kiện bằng dấu che; phần số khác giữ nguyên
export function maskGroupedPii(text) {
  return text.replace(GROUPED_RUN_PATTERN, (raw) => maskNumericRun(raw));
}
