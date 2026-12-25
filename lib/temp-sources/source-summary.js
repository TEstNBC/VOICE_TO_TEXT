// Các hàm thuần kiểm tra tập tệp hoàn chỉnh, tóm tắt metadata kho tạm, định dạng hạn xóa và kiểm điều kiện trước khi lưu.
// Dùng chung cho giao diện trình duyệt (T68) và tầng đọc nguồn tạm phía MCP connector (T71).

import {
  TEMP_SOURCE_MAX_FILES,
  TEMP_SOURCE_MAX_TRANSCRIPT_BYTES,
} from "./constants.js";

const ZERO_WIDTH_RE = /[\u200B-\u200D\u2060\uFEFF]/g;
const UTF8_ENCODER = new TextEncoder();

// Chuyển chuỗi ISO hoặc đối tượng Date hợp lệ sang mili-giây; trả NaN với null/chuỗi rỗng/sai định dạng
function parseTimestampMs(value) {
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : NaN;
  }
  if (typeof value !== "string" || !value.trim()) return NaN;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : NaN;
}

// Bỏ các ký tự khoảng trắng độ rộng 0 để khớp cách kiểm rỗng của tầng chuẩn hóa lời thoại
function stripZeroWidth(value) {
  return typeof value === "string" ? value.replace(ZERO_WIDTH_RE, "") : "";
}

// Kiểm tra danh sách bản ghi (hoặc danh sách số seq) có seq liên tục từ 0..n-1, không trùng và không thiếu
export function isCompleteSet(rows) {
  if (!Array.isArray(rows)) return false;
  const seen = new Set();
  for (const row of rows) {
    const seq = typeof row === "number" ? row : row?.seq;
    if (!Number.isInteger(seq) || seq < 0 || seq >= rows.length || seen.has(seq)) {
      return false;
    }
    seen.add(seq);
  }
  return seen.size === rows.length;
}

// Tóm tắt danh sách metadata trả về từ GET /api/nguon-tam: đếm từng loại, phát hiện bộ gửi dở và tìm hạn xóa sớm nhất
export function summarizeTempSources(sources) {
  const list = Array.isArray(sources) ? sources : [];
  const ghiChuRows = list.filter((row) => row?.kind === "ghi_chu");
  const phieuXnRows = list.filter((row) => row?.kind === "phieu_xn");
  const loiThoaiRows = list.filter((row) => row?.kind === "loi_thoai");
  const knownTotal = ghiChuRows.length + phieuXnRows.length + loiThoaiRows.length;

  const isIncomplete =
    list.length > 0 &&
    (knownTotal !== list.length ||
      !isCompleteSet(ghiChuRows) ||
      !isCompleteSet(phieuXnRows) ||
      phieuXnRows.length > 1 ||
      !isCompleteSet(loiThoaiRows) ||
      loiThoaiRows.length > 1);

  let minMs = Infinity;
  let earliestExpiresAt = "";
  for (const row of list) {
    const ms = parseTimestampMs(row?.expiresAt);
    if (Number.isFinite(ms) && ms < minMs) {
      minMs = ms;
      earliestExpiresAt = new Date(ms).toISOString();
    }
  }

  return {
    totalCount: list.length,
    hasAny: list.length > 0,
    handwritingCount: ghiChuRows.length,
    labCount: phieuXnRows.length,
    hasTranscript: loiThoaiRows.length > 0,
    isIncomplete,
    earliestExpiresAt,
  };
}

// Định dạng mốc hết hạn theo giờ máy cục bộ dạng "HH:mm dd/MM" bằng padStart
export function formatExpiry(iso) {
  const ms = parseTimestampMs(iso);
  if (!Number.isFinite(ms)) return "";
  const date = new Date(ms);
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const mo = String(date.getMonth() + 1).padStart(2, "0");
  return `${hh}:${mm} ${dd}/${mo}`;
}

// So sánh nội dung đang mở với ảnh chụp lúc lưu: so đúng tham chiếu từng File, cờ đã che và nguyên văn lời thoại
export function isSnapshotStale(snapshot, current) {
  if (!snapshot || typeof snapshot !== "object" || !current || typeof current !== "object") {
    return false;
  }

  const snapFiles = Array.isArray(snapshot.files) ? snapshot.files : [];
  const currFiles = Array.isArray(current.files) ? current.files : [];
  if (snapFiles.length !== currFiles.length) return true;
  for (let i = 0; i < snapFiles.length; i += 1) {
    if (snapFiles[i] !== currFiles[i]) return true;
  }

  const snapLab = snapshot.labFile ?? null;
  const currLab = current.labFile ?? null;
  if (snapLab !== currLab) return true;

  // Bác sĩ bỏ tích xác nhận đã che thông tin sau khi đã lưu cũng coi là trạng thái lệch với bản lưu
  if (currFiles.length > 0 && current.handwritingRedacted === false) return true;
  if (currLab !== null && current.labRedacted === false) return true;

  const snapText = typeof snapshot.text === "string" ? snapshot.text : "";
  const currText = typeof current.text === "string" ? current.text : "";
  return snapText !== currText;
}

// Báo cần hỏi xác nhận ghi đè khi lần lưu mới thiếu loại nguồn hoặc ít tệp hơn bản đang lưu trên máy chủ (nhất là sau F5)
export function needsReplaceConfirm(summaryInput, current = {}) {
  const summary = Array.isArray(summaryInput)
    ? summarizeTempSources(summaryInput)
    : summaryInput;
  if (!summary) return false;

  const nextHandwritingCount = Array.isArray(current?.files) ? current.files.length : 0;
  const nextLabCount = current?.labFile ? 1 : 0;
  const nextHasTranscript = stripZeroWidth(current?.text).trim().length > 0;

  if ((summary.handwritingCount ?? 0) > nextHandwritingCount) return true;
  if ((summary.labCount ?? 0) > nextLabCount) return true;
  if (summary.hasTranscript && !nextHasTranscript) return true;
  return false;
}

// Trả câu lý do chặn nút Lưu tạm (hoặc "" nếu đủ điều kiện); có tệp chưa tích ô đã che thì chặn toàn bộ lần lưu
export function getSaveBlockReason({
  files,
  handwritingRedacted,
  labFile,
  labRedacted,
  text,
  isLocked = false,
  isRecordingBusy = false,
} = {}) {
  if (isLocked) {
    return "Ca khám đang chờ duyệt hoặc đã ký nên không thể lưu tạm.";
  }
  if (isRecordingBusy) {
    return "Đang ghi âm, vui lòng dừng ghi âm trước khi lưu tạm.";
  }

  const fileList = Array.isArray(files) ? files : [];
  if (fileList.length > TEMP_SOURCE_MAX_FILES) {
    return "Chỉ lưu tối đa 5 tệp ghi chú viết tay cho mỗi ca.";
  }
  if (fileList.length > 0 && handwritingRedacted !== true) {
    return "Vui lòng xác nhận ảnh ghi chú đã được che họ tên và số điện thoại trước khi lưu.";
  }
  if (labFile && labRedacted !== true) {
    return "Vui lòng xác nhận phiếu xét nghiệm đã được che họ tên và số điện thoại trước khi lưu.";
  }

  const rawText = typeof text === "string" ? text : "";
  const cleanedText = stripZeroWidth(rawText).trim();
  const hasTranscript = cleanedText.length > 0;
  if (
    hasTranscript &&
    (UTF8_ENCODER.encode(rawText.trim()).byteLength > TEMP_SOURCE_MAX_TRANSCRIPT_BYTES ||
      UTF8_ENCODER.encode(cleanedText).byteLength > TEMP_SOURCE_MAX_TRANSCRIPT_BYTES)
  ) {
    return "Lời trao đổi vượt quá giới hạn 128 KB, vui lòng rút gọn trước khi lưu.";
  }

  if (fileList.length === 0 && !labFile && !hasTranscript) {
    return "Chưa có ảnh, phiếu xét nghiệm hoặc lời trao đổi để lưu tạm.";
  }

  return "";
}
