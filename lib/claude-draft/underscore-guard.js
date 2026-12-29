// T109: dấu gạch dưới "_" dùng thay dấu cách để lách bộ lọc (Amoxicillin_3_lần). Mọi luật cũ chạy lại trên bản "_" → " ".
// Chỉ dùng để QUYẾT ĐỊNH chặn thêm; nội dung được giữ lại không bị đổi.

import {
  filterSingleLine,
  filterSingleLineBase,
  isExtraBlockedLine,
  isJoinedPairBlocked,
  isJoinedPairBlockedBase,
} from "./draft-line-filter.js";
import { underscoreAsSpace } from "./invisible-chars.js";

// Dòng đơn bị chặn nếu bản thay "_" bằng dấu cách bị bất kỳ luật nào chặn
export function isBlockedAsUnderscoreSpace(text, blockKey) {
  if (!text.includes("_")) return false;
  const alt = underscoreAsSpace(text);
  return filterSingleLineBase(alt, blockKey) === null || isExtraBlockedLine(alt, true) || isExtraBlockedLine(alt);
}

// Cặp dòng liền nhau bị chặn nếu bản thay "_" bằng dấu cách bị chặn
export function isPairBlockedAsUnderscoreSpace(a, b) {
  if (!a.includes("_") && !b.includes("_")) return false;
  const [x, y] = [underscoreAsSpace(a), underscoreAsSpace(b)];
  return isJoinedPairBlockedBase(x, y) || isJoinedPairBlocked(x, y, true) || isJoinedPairBlocked(x, y);
}

// Mục trong choChuaChac/canhBao bị chặn nếu bản thay "_" bằng dấu cách bị chặn
export function isItemBlockedAsUnderscoreSpace(text) {
  return text.includes("_") && filterSingleLine(underscoreAsSpace(text)) === null;
}

// Áp bước 5 lên danh sách entries của một ô: bỏ thêm dòng đơn rồi cặp dòng (dropBlockedPairs do draft-format truyền vào)
export function applyUnderscoreGuard(entries, blockKey, dropBlockedPairs) {
  for (const entry of entries) {
    if (entry.kind === "kept" && isBlockedAsUnderscoreSpace(entry.text, blockKey)) entry.kind = "dropped";
  }
  dropBlockedPairs(entries, isPairBlockedAsUnderscoreSpace);
}
