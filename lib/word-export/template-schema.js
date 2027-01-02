// Kiểm tra điều kiện ký duyệt, làm sạch XML, che PII, xếp hạng chỉ số xét nghiệm và phân luồng mẫu Bệnh án Việt Y.
// Tuyệt đối không lấy tên bệnh nhân hoặc thông tin người ký do client tự gửi lên.

import { formatLabFlagLabel } from "../draft-merger.js";
import { partitionAndSortLabItems } from "../labs/lab-priority.js";
import { attachComputedLabFlags } from "../labs/lab-service.js";
import { maskResidualPii } from "../merge/pii-and-rx-guard.js";
import { WORD_MAX_DRAFT_LEN, WORD_MAX_LAB_FIELD_LEN, WORD_MAX_LAB_ITEMS } from "./constants.js";
import { maskLabeledNames } from "./name-guard.js";
import { parseDraftForVietYTemplate } from "./viet-y-draft-parser.js";
import { buildSafeExportFilename, cleanSingleLineText, stripInvalidXmlChars, toSafeUnicode } from "./xml-sanitizer.js";

export { buildSafeExportFilename };

const APPROVED_AT_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

// Làm sạch, che PII trên từng trường xét nghiệm và bỏ hoàn toàn cờ do client gửi lên
function sanitizeLabItemForWord(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;

  const rawValue =
    typeof item.value === "string"
      ? item.value
      : typeof item.value === "number" && Number.isFinite(item.value)
        ? String(item.value)
        : "";

  const name = cleanSingleLineText(item.name, WORD_MAX_LAB_FIELD_LEN, true);
  const value = cleanSingleLineText(rawValue, WORD_MAX_LAB_FIELD_LEN, true);
  if (!name || !value) return null;

  return {
    name,
    value,
    unit: cleanSingleLineText(item.unit, WORD_MAX_LAB_FIELD_LEN, true),
    reference: cleanSingleLineText(item.reference, WORD_MAX_LAB_FIELD_LEN, true),
  };
}

// Chuẩn hóa toàn bộ dữ liệu xuất mẫu Word từ bản ghi ca khám server, phiên bác sĩ và payload bản nháp đã duyệt
export function prepareWordTemplateData({ caseRecord, doctorUser, payload } = {}) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, status: 400, error: "Dữ liệu yêu cầu xuất file Word không hợp lệ." };
  }
  if (payload.workflowStatus !== "approved" || payload.approvalConfirmed !== true) {
    return { ok: false, status: 400, error: "Hồ sơ chưa được bác sĩ duyệt và ký xác nhận nên chưa thể xuất file Word." };
  }

  const rawDraft = typeof payload.mergedDraft === "string" ? payload.mergedDraft : "";
  const preSlicedDraft = toSafeUnicode(stripInvalidXmlChars(rawDraft, true).trim()).slice(0, WORD_MAX_DRAFT_LEN + 128);

  // Che PII trước khi cắt độ dài tối đa để SĐT/CCCD vắt qua biên cắt vẫn bị che trọn vẹn;
  // chạy thêm maskLabeledNames để bắt tên sau nhãn không có dấu hai chấm trên mọi mục
  const maskedDraft = preSlicedDraft
    .split("\n")
    .map((line) => maskLabeledNames(maskResidualPii(line)).trimEnd())
    .join("\n");
  const safeDraft = toSafeUnicode(maskedDraft.slice(0, WORD_MAX_DRAFT_LEN)).trim();
  const draftLines = safeDraft ? safeDraft.split("\n") : [];
  const hasMeaningfulLine = draftLines.some((line) => {
    const trimmed = line.trim();
    return trimmed !== "" && !/^─+$/.test(trimmed);
  });

  if (!hasMeaningfulLine) {
    return { ok: false, status: 400, error: "Nội dung bản nháp đang rỗng nên chưa thể xuất file Word." };
  }

  const rawLabs = payload.labItems ?? [];
  if (!Array.isArray(rawLabs)) {
    return { ok: false, status: 400, error: "Danh sách chỉ số xét nghiệm không hợp lệ." };
  }

  const sanitizedLabs = [];
  for (const item of rawLabs) {
    const clean = sanitizeLabItemForWord(item);
    if (clean) {
      sanitizedLabs.push(clean);
      if (sanitizedLabs.length >= WORD_MAX_LAB_ITEMS) break;
    }
  }

  // Luôn tính lại cờ chỉ số xét nghiệm ở server bằng attachComputedLabFlags rồi xếp hạng theo % mức lệch
  const labItems = attachComputedLabFlags(sanitizedLabs).map((item) => ({ ...item, flagLabel: formatLabFlagLabel(item.flag) }));
  const { priorityItems, normalItems, counts } = partitionAndSortLabItems(labItems);
  const rankedLabs = [...priorityItems, ...normalItems].map((entry) => ({
    ...entry.item,
    flag: entry.flag,
    flagLabel: formatLabFlagLabel(entry.flag),
    deviationPercent: entry.deviationPercent,
    isBorderline: entry.isBorderline,
    borderlineSide: entry.borderlineSide,
  }));

  // Chỉ lấy thông tin hành chính không định danh từ caseRecord trên server (không có họ tên bệnh nhân)
  const caseId = cleanSingleLineText(caseRecord?.id || "—", 64);
  const recordCode = cleanSingleLineText(caseRecord?.recordCode || caseRecord?.id || "—", 64);
  const ageText = typeof caseRecord?.age === "number" && Number.isFinite(caseRecord.age) ? String(caseRecord.age) : "—";
  const genderText = cleanSingleLineText(caseRecord?.gender || "—", 32);
  const department = cleanSingleLineText(caseRecord?.department || "—", 80);
  const roomText = cleanSingleLineText(caseRecord?.room || "—", 48);
  const visitTimeText = cleanSingleLineText(caseRecord?.visitTime || "—", 32);
  const visitType = cleanSingleLineText(caseRecord?.visitType || "—", 48);

  // Chỉ lấy thông tin bác sĩ ký từ phiên đăng nhập server, bỏ qua trường approvedBy nếu client gửi chèn
  const doctorLabel = cleanSingleLineText(doctorUser?.name || doctorUser?.email || "Bác sĩ phụ trách", 120) || "Bác sĩ phụ trách";
  const rawApprovedAt = typeof payload.approvedAt === "string" ? payload.approvedAt.trim() : "";
  const approvedAt = APPROVED_AT_PATTERN.test(rawApprovedAt) ? rawApprovedAt : "Đã xác nhận trong phiên";

  return {
    ok: true,
    data: {
      caseId,
      recordCode,
      ageText,
      genderText,
      ageGender: `${ageText} tuổi · ${genderText}`,
      department,
      roomText,
      visitTimeText,
      roomAndTime: `${roomText} · ${visitTimeText}`,
      visitType,
      draftLines,
      parsedDraft: parseDraftForVietYTemplate(draftLines),
      labItems,
      rankedLabs,
      labCounts: counts,
      doctorLabel,
      approvedAt,
    },
  };
}
