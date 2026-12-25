// Nghiệp vụ tiếp nhận tệp (ảnh ghi chú, phiếu xét nghiệm) và lời trao đổi để lưu vào kho tạm 72 giờ.
// Không import tầng DB; nhận `store` truyền vào và chỉ dùng MIME thật xác thực từ magic bytes.

import { getCaseForUser } from "../cases.js";
import { validateLabFile, validateLabFileMeta } from "../labs/lab-file-validator.js";
import {
  validateHandwritingFileMeta,
  validateHandwritingImage,
} from "../ocr/file-validator.js";
import { checkOcrDoctorAuth } from "../ocr/ocr-service.js";
import { saveTempSource } from "./temp-service.js";
import { prepareTranscriptForStore } from "./transcript-text.js";

const AUTH_LABEL = "lưu tạm nguồn ca khám";
const UPLOAD_FILE_KINDS = ["ghi_chu", "phieu_xn"];
const SEQ_PATTERN = /^[0-4]$/;
const FILE_COUNT_PATTERN = /^[1-5]$/;

// Tạo phản hồi lỗi HTTP thống nhất gồm status và { error }
function fail(status, error) {
  return { status, body: { error } };
}

// Kiểm tra đăng nhập, vai bác sĩ và quyền xem ca khám trước khi đọc tệp hoặc xử lý nội dung
function guardCase(user, rawCaseId) {
  const authError = checkOcrDoctorAuth(user, AUTH_LABEL);
  if (authError) return { error: authError };

  const caseId = typeof rawCaseId === "string" ? rawCaseId.trim() : "";
  if (!caseId) return { error: fail(400, "Mã ca khám không hợp lệ.") };

  const caseCheck = getCaseForUser(user, caseId);
  if (caseCheck.status !== 200) {
    return { error: { status: caseCheck.status, body: caseCheck.body } };
  }

  return { caseId };
}

// Lưu một tệp ảnh ghi chú hoặc phiếu xét nghiệm từ multipart FormData vào kho tạm
export async function saveTempFile({ user, form, store } = {}) {
  const checked = guardCase(user, form?.caseId);
  if (checked.error) return checked.error;

  // Chỉ nhận ảnh ghi chú hoặc phiếu XN qua POST; chặn loi_thoai để không né bước che PII
  const kind = typeof form?.kind === "string" ? form.kind.trim() : "";
  if (!UPLOAD_FILE_KINDS.includes(kind)) {
    return fail(400, "Loại tệp nguồn không hợp lệ.");
  }

  if (form?.redactedConfirmed !== "true") {
    return fail(
      400,
      "Vui lòng xác nhận tệp đã được che họ tên và số điện thoại trước khi lưu tạm."
    );
  }

  // Kiểm tra chuỗi số nguyên hợp lệ trước khi ép kiểu Number (tránh "" hoặc null biến thành 0)
  const rawSeq = form?.seq;
  const rawFileCount = form?.fileCount;
  if (typeof rawSeq !== "string" || !SEQ_PATTERN.test(rawSeq)) {
    return fail(400, "Thứ tự tệp nguồn không hợp lệ.");
  }
  if (typeof rawFileCount !== "string" || !FILE_COUNT_PATTERN.test(rawFileCount)) {
    return fail(400, "Số lượng tệp nguồn không hợp lệ.");
  }

  const seq = Number(rawSeq);
  const fileCount = Number(rawFileCount);
  if (seq >= fileCount) {
    return fail(400, "Thứ tự tệp nguồn vượt quá số lượng tệp.");
  }

  const file = form?.file;
  if (!file || typeof file !== "object" || typeof file.arrayBuffer !== "function") {
    return fail(400, "Vui lòng chọn tệp nguồn hợp lệ.");
  }

  // Kiểm tra dung lượng trước khi đọc arrayBuffer để tránh cấp phát RAM cho tệp vượt 5MB
  if (typeof file.size === "number") {
    const metaCheck =
      kind === "ghi_chu"
        ? validateHandwritingFileMeta({ size: file.size, type: file.type })
        : validateLabFileMeta({ size: file.size, type: file.type });
    if (!metaCheck.ok) {
      return fail(metaCheck.status, metaCheck.error);
    }
  }

  let bytes;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return fail(400, "Không thể đọc dữ liệu tệp tải lên.");
  }

  // Xác thực magic bytes thật và chỉ truyền check.mime xuống store, tuyệt đối không truyền tên tệp
  const check =
    kind === "ghi_chu"
      ? validateHandwritingImage({ bytes, declaredMime: file.type })
      : validateLabFile({ bytes, declaredMime: file.type });
  if (!check.ok) {
    return fail(check.status, check.error);
  }

  return saveTempSource({
    user,
    caseId: checked.caseId,
    kind,
    seq,
    fileCount,
    mime: check.mime,
    bytes,
    store,
  });
}

// Chuẩn hóa, che PII tồn dư và lưu lời trao đổi của ca khám vào kho tạm
export async function saveTempTranscript({ user, body, store } = {}) {
  const checked = guardCase(user, body?.caseId);
  if (checked.error) return checked.error;

  if (typeof body?.text !== "string") {
    return fail(400, "Lời trao đổi đang trống.");
  }

  const normalized = prepareTranscriptForStore(body.text);
  if (!normalized) {
    return fail(400, "Lời trao đổi đang trống.");
  }

  const bytes = new TextEncoder().encode(normalized);
  return saveTempSource({
    user,
    caseId: checked.caseId,
    kind: "loi_thoai",
    seq: 0,
    fileCount: 1,
    mime: "text/plain",
    bytes,
    store,
  });
}
