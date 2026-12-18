// Nghiệp vụ lưu/mở/xóa văn bản chữ viết tay của bác sĩ: kiểm đăng nhập + vai bác sĩ, quyền xem ca (canViewCase), làm sạch dữ liệu.
// Nhận `store` (các hàm truy vấn) để unit test chạy bằng bộ nhớ giả, không chạm PostgreSQL thật.

import { getCaseForUser } from "../cases.js";
import { checkOcrDoctorAuth } from "../ocr/ocr-service.js";
import {
  NOTE_MAX_FILE_COUNT,
  NOTE_MAX_TEXT_LENGTH,
  NOTE_PROVIDER_PATTERN,
} from "./constants.js";

const CONTROL_CHARS_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const UNAVAILABLE = { status: 503, body: { error: "Chưa lưu hoặc mở được bản ghi lúc này, vui lòng thử lại." } };

// Kiểm đăng nhập, vai bác sĩ và quyền xem ca; trả { error } nếu không đạt hoặc { caseId } đã làm sạch
function guard(user, rawCaseId) {
  const authError = checkOcrDoctorAuth(user, "lưu ghi chú viết tay");
  if (authError) return { error: authError };
  const caseId = typeof rawCaseId === "string" ? rawCaseId.trim() : "";
  if (!caseId) return { error: { status: 400, body: { error: "Mã ca khám không hợp lệ." } } };
  const caseCheck = getCaseForUser(user, caseId);
  if (caseCheck.status !== 200) return { error: { status: caseCheck.status, body: caseCheck.body } };
  return { caseId };
}

// Chuyển bản ghi DB thành dữ liệu trả về trình duyệt (chỉ các trường cần thiết)
function toNoteDto(row) {
  return {
    text: row.text,
    fileCount: row.fileCount,
    provider: row.provider,
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

// Lưu (ghi đè) văn bản chữ viết tay của bác sĩ cho một ca
export async function saveHandwritingNote({ user, body, store }) {
  const checked = guard(user, body?.caseId);
  if (checked.error) return checked.error;

  if (typeof body?.text !== "string") {
    return { status: 400, body: { error: "Văn bản cần lưu phải là chuỗi chữ." } };
  }
  const text = body.text.replace(/\r\n?/g, "\n").replace(CONTROL_CHARS_PATTERN, "").trim();
  if (!text) return { status: 400, body: { error: "Chưa có văn bản để lưu." } };
  if (text.length > NOTE_MAX_TEXT_LENGTH) {
    return { status: 400, body: { error: `Văn bản dài quá ${NOTE_MAX_TEXT_LENGTH} ký tự, hãy rút bớt trước khi lưu.` } };
  }

  const fileCount = Number.isInteger(body.fileCount) ? Math.min(Math.max(body.fileCount, 0), NOTE_MAX_FILE_COUNT) : 0;
  const rawProvider = typeof body.provider === "string" ? body.provider.trim().toLowerCase() : "";
  const provider = NOTE_PROVIDER_PATTERN.test(rawProvider) ? rawProvider : "";

  try {
    const { updatedAt } = await store.upsertHandwritingNote({ userId: user.id, caseId: checked.caseId, text, fileCount, provider });
    return { status: 200, body: { saved: true, updatedAt: new Date(updatedAt).toISOString() } };
  } catch {
    return UNAVAILABLE;
  }
}

// Mở bản đã lưu của chính bác sĩ cho một ca (note là null nếu chưa lưu)
export async function loadHandwritingNote({ user, caseId, store }) {
  const checked = guard(user, caseId);
  if (checked.error) return checked.error;
  try {
    const row = await store.findHandwritingNote({ userId: user.id, caseId: checked.caseId });
    return { status: 200, body: { note: row ? toNoteDto(row) : null } };
  } catch {
    return UNAVAILABLE;
  }
}

// Xóa bản đã lưu của chính bác sĩ cho một ca
export async function deleteHandwritingNote({ user, body, store }) {
  const checked = guard(user, body?.caseId);
  if (checked.error) return checked.error;
  try {
    const removed = await store.removeHandwritingNote({ userId: user.id, caseId: checked.caseId });
    return { status: 200, body: { deleted: removed > 0 } };
  } catch {
    return UNAVAILABLE;
  }
}
