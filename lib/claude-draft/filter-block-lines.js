// Lọc từng dòng + cặp dòng liền nhau trong một ô bản nháp Claude (tách khỏi draft-format.js để tệp gọn).

import { normalizeNoAccent } from "../merge/pii-and-rx-guard.js";
import {
  filterSingleLineBase,
  isExtraBlockedLine,
  isJoinedPairBlocked,
  isJoinedPairBlockedBase,
  rewriteClaudeSourceTags,
} from "./draft-line-filter.js";
import { dropBlockedPairs, isRelaxedLine } from "./drop-blocked-pairs.js";
import { applyUnderscoreGuard, isPairBlockedAsUnderscoreSpace } from "./underscore-guard.js";

const DOCTOR_ONLY_BLOCKS = new Set(["sec5", "sec6"]);

// Một lượt lọc đủ 5 bước. strict = true: đúng luật trước T150 (không nới "tăng <tên bệnh>")
function runFilter(inputLines, skeletonLines, blockKey, strict) {
  // Bước 1: lọc từng dòng theo đúng luật cũ trên main (chưa áp dụng mẫu chặn thêm T88)
  const entries = inputLines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return { kind: "blank", text: line };
    if (skeletonLines.has(trimmed)) return { kind: "skeleton", text: line };
    if (DOCTOR_ONLY_BLOCKS.has(blockKey)) return { kind: "dropped", text: "" };
    const safeLine = filterSingleLineBase(line, blockKey, strict);
    if (safeLine === null) return { kind: "dropped", text: "" };
    return { kind: "kept", text: safeLine, relaxed: !strict && isRelaxedLine(safeLine) };
  });

  // Bước 2: soát cặp dòng liền nhau trên kết quả bước 1 giống hệt main để không lọt nửa dòng PII/liều thuốc
  dropBlockedPairs(entries, (a, b) => isJoinedPairBlockedBase(a, b, strict));

  // Bước 3: bỏ thêm các dòng đơn và cặp dòng còn lại khớp mẫu T88 (tập giữ lại luôn là tập con của main)
  for (const entry of entries) {
    if (entry.kind === "kept" && isExtraBlockedLine(entry.text, true)) entry.kind = "dropped";
  }
  dropBlockedPairs(entries, (a, b) => isJoinedPairBlocked(a, b, true, strict));

  // Bước 4 (T103): thêm mẫu chặn mới SAU bước 3 để các cặp bị bỏ ở bước 3 không đổi (giữ tính chất tập con)
  for (const entry of entries) {
    if (entry.kind === "kept" && isExtraBlockedLine(entry.text)) entry.kind = "dropped";
  }
  dropBlockedPairs(entries, (a, b) => isJoinedPairBlocked(a, b, false, strict));

  // Bước 5 (T109): soát lại với "_" coi như dấu cách (chạy cuối nên chỉ bỏ thêm)
  applyUnderscoreGuard(entries, blockKey, dropBlockedPairs, strict);
  return entries;
}

// Mọi luật soát cặp (bước 2–5) gộp lại
const isAnyPairBlocked = (a, b) =>
  isJoinedPairBlockedBase(a, b) ||
  isJoinedPairBlocked(a, b, true) ||
  isJoinedPairBlocked(a, b) ||
  isPairBlockedAsUnderscoreSpace(a, b);

// T151: lượt nới chỉ được CỨU THÊM dòng. Dòng lượt chặt giữ thì luôn còn; dòng "được cứu" (chỉ lượt nới giữ)
// phải soát lại với hàng xóm mới, cặp bị chặn thì bỏ đúng dòng được cứu.
function mergeRescued(strictEntries, relaxedEntries) {
  const entries = relaxedEntries.map((entry, i) =>
    strictEntries[i].kind === "kept" ? { ...strictEntries[i] } : { ...entry, relaxed: entry.kind === "kept" },
  );
  let changed = true;
  while (changed) {
    changed = false;
    const live = entries.filter((entry) => entry.kind === "skeleton" || entry.kind === "kept");
    for (let i = 1; i < live.length; i += 1) {
      const pair = [live[i - 1], live[i]];
      const rescued = pair.filter((entry) => entry.kind === "kept" && entry.relaxed);
      if (!rescued.length || pair.some((entry) => entry.kind === "skeleton")) continue;
      if (!isAnyPairBlocked(pair[0].text, pair[1].text)) continue;
      for (const entry of rescued) entry.kind = "dropped";
      changed = true;
    }
  }
  return entries;
}

// Chỉ chạy lượt nới khi có thể khác lượt chặt: có dòng bị bỏ và ô có chữ "tăng" (đỡ lọc hai lần vô ích)
function filterEntries(inputLines, skeletonLines, blockKey) {
  const strictEntries = runFilter(inputLines, skeletonLines, blockKey, true);
  const hasDropped = strictEntries.some((entry) => entry.kind === "dropped");
  const hasTang = normalizeNoAccent(inputLines.join(" ").replace(/_/g, " ").normalize("NFKC")).includes("tang");
  if (!hasDropped || !hasTang) return strictEntries;
  return mergeRescued(strictEntries, runFilter(inputLines, skeletonLines, blockKey, false));
}

// Trả { keptLines, droppedCount } cho một ô
export function filterBlockLines(inputLines, skeletonLines, blockKey) {
  const entries = filterEntries(inputLines, skeletonLines, blockKey);
  const droppedCount = entries.filter((entry) => entry.kind === "dropped").length;
  const keptLines = entries
    .filter((entry) => entry.kind !== "dropped")
    .map((entry) => (entry.kind === "kept" ? rewriteClaudeSourceTags(entry.text) : entry.text));
  return { keptLines, droppedCount };
}
