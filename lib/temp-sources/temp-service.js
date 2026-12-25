// Nghiệp vụ kho lưu tạm nguồn ca khám: kiểm đăng nhập, vai bác sĩ, quyền xem ca (canViewCase) và kiểm tra dữ liệu đầu vào.
// Không import tầng DB; luôn nhận `store` truyền vào để unit test chạy bằng bộ nhớ giả.

import { getCaseForUser } from "../cases.js";
import { checkOcrDoctorAuth } from "../ocr/ocr-service.js";
import {
  TEMP_SOURCE_KINDS,
  TEMP_SOURCE_MAX_FILE_BYTES,
  TEMP_SOURCE_MAX_FILES,
  TEMP_SOURCE_MAX_TRANSCRIPT_BYTES,
  TEMP_SOURCE_MIME_BY_KIND,
} from "./constants.js";

const UNAVAILABLE = {
  status: 503,
  body: { error: "Chưa xử lý được kho lưu tạm lúc này, vui lòng thử lại." },
};

// Kiểm đăng nhập, vai bác sĩ và quyền xem ca khám
function guard(user, rawCaseId) {
  const authError = checkOcrDoctorAuth(user, "lưu tạm nguồn ca khám");
  if (authError) return { error: authError };
  const caseId = typeof rawCaseId === "string" ? rawCaseId.trim() : "";
  if (!caseId) return { error: { status: 400, body: { error: "Mã ca khám không hợp lệ." } } };
  const caseCheck = getCaseForUser(user, caseId);
  if (caseCheck.status !== 200) {
    return { error: { status: caseCheck.status, body: caseCheck.body } };
  }
  return { caseId };
}

// Kiểm tra bản ghi còn hạn so với thời điểm hiện tại ở tầng service (lọc thêm một lớp bảo vệ)
function isNotExpired(row, nowMs) {
  const expiresMs = new Date(row.expiresAt).getTime();
  return Number.isFinite(expiresMs) && expiresMs > nowMs;
}

// Chỉ trích xuất metadata an toàn, không bao giờ mang theo bytes hay data
function toMetadataDto(row) {
  return {
    kind: row.kind,
    seq: row.seq,
    mime: row.mime,
    byteSize: row.byteSize,
    expiresAt: new Date(row.expiresAt).toISOString(),
  };
}

// Lưu (hoặc ghi đè) một nguồn tạm cho ca khám của bác sĩ
export async function saveTempSource({
  user,
  caseId,
  kind,
  seq,
  fileCount,
  mime,
  bytes,
  store,
}) {
  const checked = guard(user, caseId);
  if (checked.error) return checked.error;

  if (typeof kind !== "string" || !TEMP_SOURCE_KINDS.includes(kind)) {
    return { status: 400, body: { error: "Loại nguồn ca khám không hợp lệ." } };
  }

  const allowedMimes = TEMP_SOURCE_MIME_BY_KIND[kind];
  if (typeof mime !== "string" || !allowedMimes.includes(mime)) {
    return { status: 400, body: { error: "Định dạng MIME không phù hợp với loại nguồn." } };
  }

  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0) {
    return { status: 400, body: { error: "Nội dung nguồn ca khám không hợp lệ hoặc đang rỗng." } };
  }

  const maxBytes =
    kind === "loi_thoai" ? TEMP_SOURCE_MAX_TRANSCRIPT_BYTES : TEMP_SOURCE_MAX_FILE_BYTES;
  if (bytes.byteLength > maxBytes) {
    return { status: 400, body: { error: "Dung lượng nguồn ca khám vượt quá giới hạn cho phép." } };
  }

  if (!Number.isInteger(fileCount) || fileCount < 1 || fileCount > TEMP_SOURCE_MAX_FILES) {
    return { status: 400, body: { error: "Số lượng tệp nguồn không hợp lệ." } };
  }

  if (!Number.isInteger(seq) || seq < 0 || seq >= fileCount) {
    return { status: 400, body: { error: "Thứ tự tệp nguồn không hợp lệ." } };
  }

  if (kind === "loi_thoai" && (seq !== 0 || fileCount !== 1)) {
    return { status: 400, body: { error: "Nguồn lời thoại chỉ có đúng 1 bản ghi ở vị trí 0." } };
  }

  try {
    const { expiresAt } = await store.upsertSource({
      userId: user.id,
      caseId: checked.caseId,
      kind,
      seq,
      fileCount,
      mime,
      bytes,
    });
    return {
      status: 200,
      body: { saved: true, expiresAt: new Date(expiresAt).toISOString() },
    };
  } catch {
    return UNAVAILABLE;
  }
}

// Liệt kê metadata các nguồn tạm còn hạn của một ca (dọn bản quá hạn trước khi đọc)
export async function listTempSources({ user, caseId, store }) {
  const checked = guard(user, caseId);
  if (checked.error) return checked.error;

  try {
    await store.purgeExpired();
    const rows = await store.listSources({ userId: user.id, caseId: checked.caseId });
    const nowMs = Date.now();
    const sources = rows.filter((row) => isNotExpired(row, nowMs)).map(toMetadataDto);
    return { status: 200, body: { sources } };
  } catch {
    return UNAVAILABLE;
  }
}

// Đọc đầy đủ bytes các nguồn tạm theo loại cho một ca (chỉ dùng trong server, dọn bản quá hạn trước khi đọc)
export async function readTempSources({ user, caseId, kind, store }) {
  const checked = guard(user, caseId);
  if (checked.error) return checked.error;

  if (typeof kind !== "string" || !TEMP_SOURCE_KINDS.includes(kind)) {
    return { status: 400, body: { error: "Loại nguồn ca khám không hợp lệ." } };
  }

  try {
    await store.purgeExpired();
    const rows = await store.readSources({ userId: user.id, caseId: checked.caseId, kind });
    const nowMs = Date.now();
    const sources = rows
      .filter((row) => isNotExpired(row, nowMs))
      .map((row) => ({ ...toMetadataDto(row), bytes: row.bytes }));
    return { status: 200, body: { sources } };
  } catch {
    return UNAVAILABLE;
  }
}

// Xóa toàn bộ nguồn tạm của chính bác sĩ cho một ca
export async function deleteTempSources({ user, caseId, store }) {
  const checked = guard(user, caseId);
  if (checked.error) return checked.error;

  try {
    const deletedCount = await store.deleteSourcesForCase({
      userId: user.id,
      caseId: checked.caseId,
    });
    return { status: 200, body: { deletedCount } };
  } catch {
    return UNAVAILABLE;
  }
}
