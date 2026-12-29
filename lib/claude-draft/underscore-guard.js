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
export function isBlockedAsUnderscoreSpace(text, blockKey, strict = false) {
  if (!text.includes("_")) return false;
  const alt = underscoreAsSpace(text);
  return filterSingleLineBase(alt, blockKey, strict) === null || isExtraBlockedLine(alt, true) || isExtraBlockedLine(alt);
}

// Cặp dòng liền nhau bị chặn nếu bản thay "_" bằng dấu cách bị chặn
export function isPairBlockedAsUnderscoreSpace(a, b, strict = false) {
  if (!a.includes("_") && !b.includes("_")) return false;
  const [x, y] = [underscoreAsSpace(a), underscoreAsSpace(b)];
  return (
    isJoinedPairBlockedBase(x, y, strict) || isJoinedPairBlocked(x, y, true, strict) || isJoinedPairBlocked(x, y, false, strict)
  );
}

// Mục trong choChuaChac/canhBao bị chặn nếu bản thay "_" bằng dấu cách bị chặn
export function isItemBlockedAsUnderscoreSpace(text) {
  return text.includes("_") && filterSingleLine(underscoreAsSpace(text)) === null;
}

// Áp bước 5 lên danh sách entries của một ô: bỏ thêm dòng đơn rồi cặp dòng (dropBlockedPairs do filter-block-lines truyền vào)
export function applyUnderscoreGuard(entries, blockKey, dropBlockedPairs, strict = false) {
  for (const entry of entries) {
    if (entry.kind === "kept" && isBlockedAsUnderscoreSpace(entry.text, blockKey, strict)) entry.kind = "dropped";
  }
  dropBlockedPairs(entries, (a, b) => isPairBlockedAsUnderscoreSpace(a, b, strict));
}
