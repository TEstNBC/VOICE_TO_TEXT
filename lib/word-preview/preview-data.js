// Tạo dữ liệu điền mẫu Word cho nháp CHƯA duyệt, chạy được ở trình duyệt.
// Các bước làm sạch, che PII và xếp hạng xét nghiệm phải giống prepareWordTemplateData (lib/word-export/template-schema.js)
// để chữ trên màn hình khớp file tải về. Không import file đó vì nó kéo theo mã server.

import { toWordSafeDraft } from "../auto-draft/word-safe-draft.js";
import { formatLabFlagLabel } from "../draft-merger.js";
import { attachComputedLabFlags } from "../labs/computed-flags.js";
import { partitionAndSortLabItems } from "../labs/lab-priority.js";
import { maskResidualPii } from "../merge/pii-and-rx-guard.js";
import { WORD_MAX_DRAFT_LEN, WORD_MAX_LAB_FIELD_LEN, WORD_MAX_LAB_ITEMS } from "../word-export/constants.js";
import { maskLabeledNames } from "../word-export/name-guard.js";
import { parseDraftForVietYTemplate } from "../word-export/viet-y-draft-parser.js";
import { cleanSingleLineText, stripInvalidXmlChars, toSafeUnicode } from "../word-export/xml-sanitizer.js";

// Hàm này không biết trạng thái duyệt nên phần ký chỉ ghi chữ trung tính, không bao giờ ghi như đã ký
export const PREVIEW_DOCTOR_LABEL = "[BS ký khi duyệt hồ sơ]";
export const PREVIEW_APPROVED_AT = "[ghi khi duyệt hồ sơ]";

function cleanLabItem(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;
  const rawValue = typeof item.value === "number" && Number.isFinite(item.value) ? String(item.value) : item.value;
  const field = (value) => cleanSingleLineText(value, WORD_MAX_LAB_FIELD_LEN, true);
  const name = field(item.name);
  const value = typeof rawValue === "string" ? field(rawValue) : "";
  return name && value ? { name, value, unit: field(item.unit), reference: field(item.reference) } : null;
}

// Tính lại cờ rồi xếp theo mức lệch, giống bản xuất Word
function rankLabs(rawItems) {
  const cleaned = (Array.isArray(rawItems) ? rawItems : []).map(cleanLabItem).filter(Boolean).slice(0, WORD_MAX_LAB_ITEMS);
  const labItems = attachComputedLabFlags(cleaned).map((item) => ({ ...item, flagLabel: formatLabFlagLabel(item.flag) }));
  const { priorityItems, normalItems, counts } = partitionAndSortLabItems(labItems);
  const rankedLabs = [...priorityItems, ...normalItems].map((entry) => ({
    ...entry.item,
    flag: entry.flag,
    flagLabel: formatLabFlagLabel(entry.flag),
    deviationPercent: entry.deviationPercent,
    isBorderline: entry.isBorderline,
    borderlineSide: entry.borderlineSide,
  }));
  return { labItems, rankedLabs, labCounts: counts };
}

// Che PII trước khi cắt độ dài để SĐT/CCCD nằm vắt qua chỗ cắt vẫn bị che trọn.
// isTooLong tính trên đúng chuỗi đã làm sạch + che PII, trước khi cắt ở WORD_MAX_DRAFT_LEN
function toDraftLines(mergedDraft) {
  const raw = toWordSafeDraft(typeof mergedDraft === "string" ? mergedDraft : "");
  const cleaned = toSafeUnicode(stripInvalidXmlChars(raw, true).trim());
  const sliced = cleaned.slice(0, WORD_MAX_DRAFT_LEN + 128);
  // Lần cắt đầu đã bỏ chữ thì chắc chắn là quá dài, dù che PII/bỏ dấu cách làm chuỗi co lại dưới giới hạn
  const droppedOnFirstCut = cleaned.length > sliced.length;
  const masked = sliced.split("\n").map((line) => maskLabeledNames(maskResidualPii(line)).trimEnd()).join("\n");
  const isTooLong = droppedOnFirstCut || masked.trimEnd().length > WORD_MAX_DRAFT_LEN;
  const safe = toSafeUnicode(masked.slice(0, WORD_MAX_DRAFT_LEN)).trim();
  return { lines: safe ? safe.split("\n") : [], isTooLong };
}

export function buildPreviewData({ mergedDraft = "", currentCase = null, labItems = [] } = {}) {
  const text = (value, maxLen) => cleanSingleLineText(value || "—", maxLen);
  const { lines: draftLines, isTooLong: isDraftTooLong } = toDraftLines(mergedDraft);
  const ageText = typeof currentCase?.age === "number" && Number.isFinite(currentCase.age) ? String(currentCase.age) : "—";
  const genderText = text(currentCase?.gender, 32);
  const roomText = text(currentCase?.room, 48);
  const visitTimeText = text(currentCase?.visitTime, 32);

  return {
    caseId: text(currentCase?.id, 64),
    recordCode: text(currentCase?.recordCode || currentCase?.id, 64),
    ageText,
    genderText,
    ageGender: `${ageText} tuổi · ${genderText}`,
    department: text(currentCase?.department, 80),
    roomText,
    visitTimeText,
    roomAndTime: `${roomText} · ${visitTimeText}`,
    visitType: text(currentCase?.visitType, 48),
    draftLines,
    isDraftTooLong,
    parsedDraft: parseDraftForVietYTemplate(draftLines),
    ...rankLabs(labItems),
    doctorLabel: PREVIEW_DOCTOR_LABEL,
    approvedAt: PREVIEW_APPROVED_AT,
  };
}
