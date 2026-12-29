// Chuẩn hóa, kiểm cấu trúc và lọc an toàn bản nháp HSBA do Claude lập theo khung chuẩn Phòng khám Việt Y.
// Lưu bản NFC (giữ 10⁹/L, m²), soát an toàn trên bản sao NFKC và ghép các ô hợp lệ trở lại khung mẫu server.

import { DRAFT_BLOCK_TITLES } from "../auto-draft/draft-sync.js";
import { composeVietYDraft } from "../merge/viet-y-draft-composer.js";
import {
  extractEditableBlocksFromDraft,
  listDraftLines,
  replaceEditableBlockInDraft,
} from "../merge/viet-y-editor-sync.js";
import { normalizeForStore, unifyDigitDashes } from "../temp-sources/transcript-text.js";
import {
  filterSingleLine,
  filterSingleLineBase,
  isExtraBlockedLine,
  isJoinedPairBlocked,
  isJoinedPairBlockedBase,
  rewriteClaudeSourceTags,
} from "./draft-line-filter.js";
import { stripInvisibleChars } from "./invisible-chars.js";
import { applyUnderscoreGuard, isItemBlockedAsUnderscoreSpace } from "./underscore-guard.js";

const BLOCK_KEYS = Object.keys(DRAFT_BLOCK_TITLES);
const BLOCK_KEY_SET = new Set(BLOCK_KEYS);
const DOCTOR_ONLY_BLOCKS = new Set(["sec5", "sec6"]);
const CASE_ID_ANYWHERE_RE = /Mã\s+ca\s+khám\s*:\s*([^|\n\[]+)/gi;
const OUTSIDE_SECTION_LABEL = "Ngoài các mục mẫu";
const HEADING_GUARD_CHAR = "\uE000";

// Dựng chuỗi khung chuẩn Việt Y từ bản ghi ca khám (không nguồn) dùng chung cho T69 và T71
export function buildDraftSkeleton(caseRecord) {
  return composeVietYDraft({ caseRecord });
}

// Chuẩn hóa, che PII và lọc an toàn từng mục trong mảng choChuaChac / canhBao
export function sanitizeClaudeListItem(rawItem) {
  const normalized = stripInvisibleChars(normalizeForStore(String(rawItem ?? ""))).replace(/\r?\n/g, " ").trim();
  if (!normalized) return null;
  if (isItemBlockedAsUnderscoreSpace(normalized)) return null; // T109
  const filtered = filterSingleLine(normalized);
  return filtered ? filtered.trim() : null;
}

// Kiểm tra mọi dòng "Mã ca khám:" ở bất kỳ đâu trong nháp phải khớp mã ca đang lưu
function hasMismatchedCaseId(text, expectedCaseId) {
  if (!expectedCaseId) return false;
  for (const variant of [text, unifyDigitDashes(text.normalize("NFKC"))]) {
    for (const match of variant.matchAll(CASE_ID_ANYWHERE_RE)) {
      const statedId = match[1].trim();
      if (statedId && statedId !== expectedCaseId) return true;
    }
  }
  return false;
}

// Khóa các tiêu đề mẫu chính xác đã có mặt để dòng giả tiêu đề bên trong ô không cướp ranh giới mục
function guardNonHeadingLines(cleanText, skeleton) {
  const exactByLower = new Map(
    listDraftLines(skeleton)
      .filter((entry) => entry.isHeading)
      .map((entry) => [entry.line.trim().toLowerCase(), entry.key])
  );
  const lines = cleanText.split("\n");
  const presentKeys = new Set();
  for (const line of lines) {
    const key = exactByLower.get(line.trim().toLowerCase());
    if (key) presentKeys.add(key);
  }
  if (presentKeys.size < exactByLower.size) return cleanText;

  const seenKeys = new Set();
  return lines
    .map((line) => {
      if (!line.trim()) return line;
      const key = exactByLower.get(line.trim().toLowerCase());
      if (key && !seenKeys.has(key)) {
        seenKeys.add(key);
        return line;
      }
      return `${HEADING_GUARD_CHAR}${line}`;
    })
    .join("\n");
}

const stripGuard = (text) => String(text ?? "").replaceAll(HEADING_GUARD_CHAR, "");

function dropBlockedPairs(entries, isPairBlocked) {
  const nonBlankIndices = entries
    .map((entry, idx) => (entry.kind === "skeleton" || entry.kind === "kept" ? idx : -1))
    .filter((idx) => idx >= 0);
  const pairDropped = new Set();
  for (let i = 0; i + 1 < nonBlankIndices.length; i += 1) {
    const idxA = nonBlankIndices[i];
    const idxB = nonBlankIndices[i + 1];
    if (entries[idxA].kind === "kept" && entries[idxB].kind === "kept") {
      if (isPairBlocked(entries[idxA].text, entries[idxB].text)) {
        pairDropped.add(idxA);
        pairDropped.add(idxB);
      }
    }
  }
  for (const idx of pairDropped) entries[idx].kind = "dropped";
}

// Lọc từng dòng + cặp dòng liền nhau trong một ô; trả { keptLines, droppedCount }
function filterBlockLines(inputLines, skeletonLines, blockKey) {
  // Bước 1: lọc từng dòng theo đúng luật cũ trên main (chưa áp dụng mẫu chặn thêm T88)
  const entries = inputLines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return { kind: "blank", text: line };
    if (skeletonLines.has(trimmed)) return { kind: "skeleton", text: line };
    if (DOCTOR_ONLY_BLOCKS.has(blockKey)) return { kind: "dropped", text: "" };
    const safeLine = filterSingleLineBase(line, blockKey);
    return safeLine === null ? { kind: "dropped", text: "" } : { kind: "kept", text: safeLine };
  });

  // Bước 2: soát cặp dòng liền nhau trên kết quả bước 1 giống hệt main để không lọt nửa dòng PII/liều thuốc
  dropBlockedPairs(entries, isJoinedPairBlockedBase);

  // Bước 3: bỏ thêm các dòng đơn và cặp dòng còn lại khớp mẫu T88 (tập giữ lại luôn là tập con của main)
  for (const entry of entries) {
    if (entry.kind === "kept" && isExtraBlockedLine(entry.text, true)) entry.kind = "dropped";
  }
  dropBlockedPairs(entries, (a, b) => isJoinedPairBlocked(a, b, true));

  // Bước 4 (T103): thêm mẫu chặn mới SAU bước 3 để các cặp bị bỏ ở bước 3 không đổi (giữ tính chất tập con)
  for (const entry of entries) {
    if (entry.kind === "kept" && isExtraBlockedLine(entry.text)) entry.kind = "dropped";
  }
  dropBlockedPairs(entries, isJoinedPairBlocked);

  // Bước 5 (T109): soát lại với "_" coi như dấu cách (chạy cuối nên chỉ bỏ thêm)
  applyUnderscoreGuard(entries, blockKey, dropBlockedPairs);
  const droppedCount = entries.filter((entry) => entry.kind === "dropped").length;
  const keptLines = entries
    .filter((entry) => entry.kind !== "dropped")
    .map((entry) => (entry.kind === "kept" ? rewriteClaudeSourceTags(entry.text) : entry.text));
  return { keptLines, droppedCount };
}

// Kiểm tra bản nháp Claude theo khung chuẩn, lọc từng dòng/cặp dòng và ghép lại vào khung mẫu (T109: bỏ ký tự tàng hình trước khi lọc)
export function sanitizeClaudeDraft({ banNhap, caseRecord } = {}) {
  const normalized = stripGuard(stripInvisibleChars(normalizeForStore(String(banNhap ?? ""))).replace(/\r\n/g, "\n"));
  if (!normalized.trim()) {
    return { ok: false, text: "", removed: [], error: "Bản nháp đang trống." };
  }

  const skeleton = buildDraftSkeleton(caseRecord);
  const guarded = guardNonHeadingLines(normalized, skeleton);
  const { hasVietYBlocks, blocks } = extractEditableBlocksFromDraft(guarded);
  const missingKeys = BLOCK_KEYS.filter((key) => blocks[key] === undefined);
  if (!hasVietYBlocks || missingKeys.length > 0) {
    const names = missingKeys.map((key) => DRAFT_BLOCK_TITLES[key]).join(", ");
    return {
      ok: false,
      text: "",
      removed: [],
      error: `Bản nháp thiếu mục: ${names}. Hãy giữ đủ tiêu đề của mẫu.`,
    };
  }

  const expectedCaseId = typeof caseRecord?.id === "string" ? caseRecord.id.trim() : "";
  if (hasMismatchedCaseId(normalized, expectedCaseId)) {
    return {
      ok: false,
      text: "",
      removed: [],
      error: "Bản nháp ghi mã ca khác với ca đang lưu.",
    };
  }

  const skeletonBlocks = extractEditableBlocksFromDraft(skeleton).blocks;
  const removed = [];
  let resultDraft = skeleton;

  for (const key of BLOCK_KEYS) {
    const skeletonBody = String(skeletonBlocks[key] ?? "");
    const skeletonLines = new Set(skeletonBody.split("\n").map((line) => line.trim()));
    const inputLines = stripGuard(blocks[key]).split("\n");
    const { keptLines, droppedCount } = filterBlockLines(inputLines, skeletonLines, key);

    if (droppedCount > 0) {
      removed.push({ section: DRAFT_BLOCK_TITLES[key], count: droppedCount });
    }
    // Mục 1 luôn giữ nguyên thông tin hành chính từ khung máy chủ, không nhận chữ Claude thay vào
    const nextBody = key === "sec1" ? skeletonBody : keptLines.join("\n");
    resultDraft = replaceEditableBlockInDraft(resultDraft, key, nextBody);
  }

  const outsideCount = listDraftLines(guarded).filter(
    (entry) => !entry.isHeading && !BLOCK_KEY_SET.has(entry.key) && stripGuard(entry.line).trim() !== ""
  ).length;
  if (outsideCount > 0) {
    removed.push({ section: OUTSIDE_SECTION_LABEL, count: outsideCount });
  }

  return { ok: true, text: resultDraft, removed, error: "" };
}
