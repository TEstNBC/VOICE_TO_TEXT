// Chuẩn hóa, kiểm cấu trúc và lọc an toàn bản nháp HSBA do Claude lập theo khung chuẩn Phòng khám Việt Y.
// Lưu bản NFC (giữ 10⁹/L, m²), chỉ soát an toàn trên bản sao NFKC; ghép lại vào khung bằng replaceEditableBlockInDraft.

import { DRAFT_BLOCK_TITLES } from "../auto-draft/draft-sync.js";
import {
  containsUnauthorisedDiagnosisOrRx,
  isBlockedSectionHeading,
  maskResidualPii,
} from "../merge/pii-and-rx-guard.js";
import { composeVietYDraft } from "../merge/viet-y-draft-composer.js";
import {
  extractEditableBlocksFromDraft,
  listDraftLines,
  replaceEditableBlockInDraft,
} from "../merge/viet-y-editor-sync.js";
import { normalizeForStore, unifyDigitDashes } from "../temp-sources/transcript-text.js";

const BLOCK_KEYS = Object.keys(DRAFT_BLOCK_TITLES);
const BLOCK_KEY_SET = new Set(BLOCK_KEYS);
const LAB_TAG_RE = /\[Nguồn:\s*xét nghiệm\]\s*$/i;
const CLAUDE_LAB_TAG = "[Nguồn: phiếu xét nghiệm, Claude đọc]";
const CASE_ID_LINE_RE = /Mã\s+ca\s+khám\s*:\s*([^|\n]+)/i;
const OUTSIDE_SECTION_LABEL = "Ngoài các mục mẫu";

// Dựng chuỗi khung chuẩn Việt Y từ bản ghi ca khám (không nguồn) dùng chung cho T69 và T71
export function buildDraftSkeleton(caseRecord) {
  return composeVietYDraft({ caseRecord });
}

// Kiểm tra dòng chữ IN HOA lạ (không phải bullet, không có nhãn nguồn, không có dấu ':')
function isStrangeUppercaseHeading(nfkcLine, cleaned) {
  const trimmed = nfkcLine.trim();
  if (/^[-*•]\s+/.test(trimmed) || /\[Nguồn:/i.test(trimmed) || trimmed.includes(":")) {
    return false;
  }
  const heading = cleaned.replace(/^#+\s*/, "").replace(/\*\*/g, "").trim();
  if (!heading || heading.length > 80 || !/\p{L}/u.test(heading)) return false;
  if (heading !== heading.toUpperCase()) return false;
  return isBlockedSectionHeading(heading);
}

// Lọc một dòng văn bản (đã chuẩn hóa NFC): che PII theo dòng rồi soát trên bản sao NFKC như A5
function filterSingleLine(line) {
  const masked = maskResidualPii(line);
  const nfkc = unifyDigitDashes(masked.normalize("NFKC"));

  // Nếu trên bản NFKC vẫn còn PII tồn dư (lách qua ký tự đặc biệt) thì bỏ cả dòng
  if (maskResidualPii(nfkc) !== nfkc) return null;

  const cleaned = nfkc
    .trim()
    .replace(/^[-*•]\s+/, "")
    .replace(/\s*\[Nguồn:\s*[^\]]+\]\s*$/i, "")
    .trim();

  if (cleaned && containsUnauthorisedDiagnosisOrRx(cleaned)) return null;
  if (cleaned && isStrangeUppercaseHeading(nfkc, cleaned)) return null;

  return masked;
}

// Chuẩn hóa, che PII và lọc an toàn từng mục trong mảng choChuaChac / canhBao
export function sanitizeClaudeListItem(rawItem) {
  const normalized = normalizeForStore(String(rawItem ?? "")).replace(/\r?\n/g, " ").trim();
  if (!normalized) return null;
  const filtered = filterSingleLine(normalized);
  return filtered ? filtered.trim() : null;
}

// Kiểm tra bản nháp Claude theo khung chuẩn, lọc từng dòng an toàn và ghép lại vào khung mẫu
export function sanitizeClaudeDraft({ banNhap, caseRecord } = {}) {
  const normalized = normalizeForStore(String(banNhap ?? "")).replace(/\r\n/g, "\n");
  if (!normalized.trim()) {
    return { ok: false, text: "", removed: [], error: "Bản nháp đang trống." };
  }

  const { hasVietYBlocks, blocks } = extractEditableBlocksFromDraft(normalized);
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

  // So mã ca khám ghi trong Mục 1 với mã ca đang lưu để tránh ghi nhầm ca
  const expectedCaseId = typeof caseRecord?.id === "string" ? caseRecord.id.trim() : "";
  const caseIdMatch = String(blocks.sec1 ?? "").match(CASE_ID_LINE_RE);
  if (expectedCaseId && caseIdMatch) {
    const statedId = caseIdMatch[1].trim();
    if (statedId && statedId !== expectedCaseId) {
      return {
        ok: false,
        text: "",
        removed: [],
        error: "Bản nháp ghi mã ca khác với ca đang lưu.",
      };
    }
  }

  const skeleton = buildDraftSkeleton(caseRecord);
  const skeletonBlocks = extractEditableBlocksFromDraft(skeleton).blocks;
  const removed = [];
  let resultDraft = skeleton;

  for (const key of BLOCK_KEYS) {
    const skeletonLines = new Set(
      String(skeletonBlocks[key] ?? "")
        .split("\n")
        .map((line) => line.trim())
    );
    const inputLines = String(blocks[key] ?? "").split("\n");
    const keptLines = [];
    let droppedCount = 0;

    for (const line of inputLines) {
      const trimmed = line.trim();
      if (!trimmed || skeletonLines.has(trimmed)) {
        keptLines.push(line);
        continue;
      }

      const safeLine = filterSingleLine(line);
      if (safeLine === null) {
        droppedCount += 1;
        continue;
      }
      // Đổi nhãn "[Nguồn: xét nghiệm]" để Word không bỏ qua khi tải lại trang không có labItems
      keptLines.push(safeLine.replace(LAB_TAG_RE, CLAUDE_LAB_TAG));
    }

    if (droppedCount > 0) {
      removed.push({ section: DRAFT_BLOCK_TITLES[key], count: droppedCount });
    }
    resultDraft = replaceEditableBlockInDraft(resultDraft, key, keptLines.join("\n"));
  }

  // Chữ nằm ngoài các ô mẫu bị bỏ vì chỉ ghép các ô hợp lệ vào khung; ghi nhận vào cảnh báo
  const outsideCount = listDraftLines(normalized).filter(
    (entry) => !entry.isHeading && !BLOCK_KEY_SET.has(entry.key) && entry.line.trim() !== ""
  ).length;
  if (outsideCount > 0) {
    removed.push({ section: OUTSIDE_SECTION_LABEL, count: outsideCount });
  }

  return { ok: true, text: resultDraft, removed, error: "" };
}
