// Kiểm tra điều kiện ký duyệt, làm sạch XML, che PII và chuẩn hóa dữ liệu mẫu xuất Word (.docx).
// Tuyệt đối không lấy tên bệnh nhân hoặc thông tin người ký do client tự gửi lên.

import { formatLabFlagLabel } from "../draft-merger.js";
import { attachComputedLabFlags } from "../labs/lab-service.js";
import { maskResidualPii } from "../merge/pii-and-rx-guard.js";
import {
  WORD_MAX_APPROVED_AT_LEN,
  WORD_MAX_DRAFT_LEN,
  WORD_MAX_LAB_FIELD_LEN,
  WORD_MAX_LAB_ITEMS,
} from "./constants.js";

// Xóa ký tự điều khiển không hợp lệ trong XML 1.0 (0x00-0x1F trừ tab/xuống dòng khi cho phép, 0x7F, 0xFFFE, 0xFFFF)
function stripInvalidXmlChars(rawValue, preserveLineBreaks = false) {
  const normalized = String(rawValue ?? "").replace(/\r\n?/g, "\n");
  let output = "";

  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    const isAllowedBreak = preserveLineBreaks && (code === 0x09 || code === 0x0a);
    const isInvalid =
      (!isAllowedBreak && (code <= 0x1f || code === 0x7f)) ||
      code === 0xfffe ||
      code === 0xffff;

    if (!isInvalid) {
      output += normalized[i];
    } else if (!preserveLineBreaks && (code === 0x09 || code === 0x0a)) {
      output += " ";
    }
  }

  return output;
}

// Làm sạch chuỗi ngắn một dòng dùng cho ô bảng xét nghiệm và thông tin hành chính
function cleanSingleLineText(rawValue, maxLen = WORD_MAX_LAB_FIELD_LEN) {
  return stripInvalidXmlChars(rawValue, false)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

// Tạo tên file .docx an toàn từ mã ca khám (chỉ giữ [A-Za-z0-9-])
export function buildSafeExportFilename(caseId) {
  const safeId = String(caseId ?? "").replace(/[^A-Za-z0-9-]/g, "");
  return `Ho-so-${safeId || "ca-kham"}.docx`;
}

// Làm sạch, che PII trên từng trường xét nghiệm và bỏ hoàn toàn cờ do client gửi lên
function sanitizeLabItemForWord(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    return null;
  }

  const rawValue =
    typeof item.value === "string"
      ? item.value
      : typeof item.value === "number" && Number.isFinite(item.value)
        ? String(item.value)
        : "";

  const name = maskResidualPii(cleanSingleLineText(item.name));
  const value = maskResidualPii(cleanSingleLineText(rawValue));
  if (!name || !value) {
    return null;
  }

  return {
    name,
    value,
    unit: maskResidualPii(cleanSingleLineText(item.unit)),
    reference: maskResidualPii(cleanSingleLineText(item.reference)),
  };
}

// Chuẩn hóa toàn bộ dữ liệu xuất mẫu Word từ bản ghi ca khám server, phiên bác sĩ và payload bản nháp đã duyệt
export function prepareWordTemplateData({ caseRecord, doctorUser, payload } = {}) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return {
      ok: false,
      status: 400,
      error: "Dữ liệu yêu cầu xuất file Word không hợp lệ.",
    };
  }

  if (payload.workflowStatus !== "approved" || payload.approvalConfirmed !== true) {
    return {
      ok: false,
      status: 400,
      error:
        "Hồ sơ chưa được bác sĩ duyệt và ký xác nhận nên chưa thể xuất file Word.",
    };
  }

  const rawDraft = typeof payload.mergedDraft === "string" ? payload.mergedDraft : "";
  const cleanedDraft = stripInvalidXmlChars(rawDraft, true)
    .trim()
    .slice(0, WORD_MAX_DRAFT_LEN);

  if (!cleanedDraft) {
    return {
      ok: false,
      status: 400,
      error: "Nội dung bản nháp đang rỗng nên chưa thể xuất file Word.",
    };
  }

  // Che toàn bộ thông tin định danh còn sót trên từng dòng văn bản bản duyệt
  const draftLines = cleanedDraft
    .split("\n")
    .map((line) => maskResidualPii(line).trimEnd());

  const rawLabs = payload.labItems ?? [];
  if (!Array.isArray(rawLabs)) {
    return {
      ok: false,
      status: 400,
      error: "Danh sách chỉ số xét nghiệm không hợp lệ.",
    };
  }

  const sanitizedLabs = [];
  for (const item of rawLabs) {
    const clean = sanitizeLabItemForWord(item);
    if (clean) {
      sanitizedLabs.push(clean);
      if (sanitizedLabs.length >= WORD_MAX_LAB_ITEMS) break;
    }
  }

  // Luôn tính lại cờ chỉ số xét nghiệm ở server bằng attachComputedLabFlags
  const labItems = attachComputedLabFlags(sanitizedLabs).map((item) => ({
    ...item,
    flagLabel: formatLabFlagLabel(item.flag),
  }));

  // Chỉ lấy thông tin hành chính không định danh từ caseRecord trên server (không có họ tên bệnh nhân)
  const caseId = cleanSingleLineText(caseRecord?.id || "—", 64);
  const recordCode = cleanSingleLineText(
    caseRecord?.recordCode || caseRecord?.id || "—",
    64
  );
  const ageText =
    typeof caseRecord?.age === "number" && Number.isFinite(caseRecord.age)
      ? String(caseRecord.age)
      : "—";
  const genderText = cleanSingleLineText(caseRecord?.gender || "—", 32);
  const department = cleanSingleLineText(caseRecord?.department || "—", 80);
  const roomText = cleanSingleLineText(caseRecord?.room || "—", 48);
  const visitTimeText = cleanSingleLineText(caseRecord?.visitTime || "—", 32);
  const visitType = cleanSingleLineText(caseRecord?.visitType || "—", 48);

  // Chỉ lấy thông tin bác sĩ ký từ phiên đăng nhập server, bỏ qua trường approvedBy nếu client gửi chèn
  const doctorLabel =
    cleanSingleLineText(
      doctorUser?.name || doctorUser?.email || "Bác sĩ phụ trách",
      120
    ) || "Bác sĩ phụ trách";

  const approvedAt =
    cleanSingleLineText(
      typeof payload.approvedAt === "string" ? payload.approvedAt : "",
      WORD_MAX_APPROVED_AT_LEN
    ) || "Đã xác nhận trong phiên";

  return {
    ok: true,
    data: {
      caseId,
      recordCode,
      ageGender: `${ageText} tuổi · ${genderText}`,
      department,
      roomAndTime: `${roomText} · ${visitTimeText}`,
      visitType,
      draftLines,
      labItems,
      doctorLabel,
      approvedAt,
    },
  };
}
