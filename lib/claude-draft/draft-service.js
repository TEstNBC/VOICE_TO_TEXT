// Nghiệp vụ bản nháp HSBA từ Claude: kiểm quyền bác sĩ + quyền xem ca, kiểm tra định dạng, che PII, lọc an toàn.
// Không import tầng DB; luôn nhận `store` truyền vào để unit test chạy bằng bộ nhớ giả.

import { getCaseForUser } from "../cases.js";
import { checkOcrDoctorAuth } from "../ocr/ocr-service.js";
import { sanitizeClaudeDraft, sanitizeClaudeListItem } from "./draft-format.js";

const AUTH_LABEL = "xem bản nháp từ Claude";
export const MAX_INPUT_LEN = 60_000;
export const MAX_CLEAN_LEN = 11_000;
export const MAX_LIST_ITEMS = 50;
export const MAX_LIST_ITEM_LEN = 500;
const MAX_DRAFT_ID_LEN = 128;

const ERR_EMPTY = "Bản nháp đang trống.";
const ERR_TOO_LONG = "Bản nháp quá dài, hãy rút gọn dưới 11.000 ký tự.";
const ERR_INVALID_LISTS = "Danh sách chỗ chưa chắc hoặc cảnh báo không hợp lệ.";
const ERR_INVALID_ID_OR_STATUS = "Mã hoặc trạng thái bản nháp không hợp lệ.";
const ERR_CONFLICT = "Bản nháp này đã được thay, đã xoá hoặc hết hạn. Hãy tải lại.";
const UNAVAILABLE = {
  status: 503,
  body: { error: "Chưa xử lý được bản nháp từ Claude lúc này, vui lòng thử lại." },
};

// Kiểm đăng nhập, vai bác sĩ và quyền xem ca khám qua hàm dùng chung getCaseForUser
function guard(user, rawCaseId) {
  const authError = checkOcrDoctorAuth(user, AUTH_LABEL);
  if (authError) return { error: authError };
  const caseId = typeof rawCaseId === "string" ? rawCaseId.trim() : "";
  if (!caseId) return { error: { status: 400, body: { error: "Mã ca khám không hợp lệ." } } };
  const caseCheck = getCaseForUser(user, caseId);
  if (caseCheck.status !== 200) return { error: { status: caseCheck.status, body: caseCheck.body } };
  return { caseId, caseRecord: caseCheck.body.case };
}

// Kiểm tra mảng chuỗi choChuaChac / canhBao: tối đa 50 mục, mỗi mục tối đa 500 ký tự
function isValidStringList(list) {
  return (
    Array.isArray(list) &&
    list.length <= MAX_LIST_ITEMS &&
    list.every((item) => typeof item === "string" && item.length <= MAX_LIST_ITEM_LEN)
  );
}

// Kiểm tra hạn sống ở tầng service để chặn dòng quá hạn ngay cả khi store giả trả sót
function isNotExpired(row, nowMs) {
  const expiresMs = new Date(row?.expiresAt).getTime();
  return Number.isFinite(expiresMs) && expiresMs > nowMs;
}

// Chuẩn hóa mã bản nháp; trả chuỗi rỗng nếu không hợp lệ
function parseDraftId(rawId) {
  if (typeof rawId !== "string") return "";
  const trimmed = rawId.trim();
  return trimmed && trimmed.length <= MAX_DRAFT_ID_LEN ? trimmed : "";
}

// Lưu (hoặc ghi đè) bản nháp từ Claude sau khi kiểm cấu trúc, che PII và lọc dòng không an toàn
export async function saveClaudeDraft({ user, caseId, banNhap, choChuaChac = [], canhBao = [], store }) {
  const checked = guard(user, caseId);
  if (checked.error) return checked.error;

  if (typeof banNhap !== "string" || !banNhap.trim()) return { status: 400, body: { error: ERR_EMPTY } };
  if (banNhap.length > MAX_INPUT_LEN) return { status: 400, body: { error: ERR_TOO_LONG } };
  if (!isValidStringList(choChuaChac) || !isValidStringList(canhBao)) {
    return { status: 400, body: { error: ERR_INVALID_LISTS } };
  }

  const sanitized = sanitizeClaudeDraft({ banNhap, caseRecord: checked.caseRecord });
  if (!sanitized.ok) return { status: 400, body: { error: sanitized.error } };
  if (!sanitized.text.trim()) return { status: 400, body: { error: ERR_EMPTY } };
  if (sanitized.text.length > MAX_CLEAN_LEN) return { status: 400, body: { error: ERR_TOO_LONG } };

  const cleanUncertain = choChuaChac.map(sanitizeClaudeListItem).filter(Boolean);
  const cleanWarnings = canhBao.map(sanitizeClaudeListItem).filter(Boolean);
  // Gộp cảnh báo theo từng mục bị bỏ dòng, tuyệt đối không lặp lại nội dung dòng bị chặn
  for (const entry of sanitized.removed) {
    cleanWarnings.push(`Đã bỏ ${entry.count} dòng không an toàn ở ${entry.section}.`);
  }

  try {
    const { expiresAt } = await store.upsertDraft({
      userId: user.id,
      caseId: checked.caseId,
      payload: { banNhap: sanitized.text, choChuaChac: cleanUncertain, canhBao: cleanWarnings },
    });
    return {
      status: 200,
      body: { saved: true, expiresAt: new Date(expiresAt).toISOString(), removed: sanitized.removed },
    };
  } catch {
    return UNAVAILABLE;
  }
}

// Đọc bản nháp Claude còn hạn của một ca (dọn quá hạn trước; trả cả bản đã nhận để bác sĩ đưa lại sau F5)
export async function loadClaudeDraft({ user, caseId, store }) {
  const checked = guard(user, caseId);
  if (checked.error) return checked.error;

  try {
    await store.purgeExpiredDrafts();
    const row = await store.readDraft({ userId: user.id, caseId: checked.caseId });
    if (!row || !isNotExpired(row, Date.now())) return { status: 200, body: { draft: null } };
    return {
      status: 200,
      body: {
        draft: {
          id: row.id,
          status: row.status,
          banNhap: row.banNhap,
          choChuaChac: Array.isArray(row.choChuaChac) ? row.choChuaChac : [],
          canhBao: Array.isArray(row.canhBao) ? row.canhBao : [],
          createdAt: new Date(row.createdAt).toISOString(),
          expiresAt: new Date(row.expiresAt).toISOString(),
        },
      },
    };
  } catch {
    return UNAVAILABLE;
  }
}

// Đánh dấu bản nháp đã được bác sĩ đưa vào hồ sơ (chỉ nhận trạng thái da_nhan và khớp đúng id)
export async function markClaudeDraft({ user, caseId, id, status, store }) {
  const checked = guard(user, caseId);
  if (checked.error) return checked.error;

  const targetId = parseDraftId(id);
  if (!targetId || status !== "da_nhan") return { status: 400, body: { error: ERR_INVALID_ID_OR_STATUS } };

  try {
    const updated = await store.updateStatus({ userId: user.id, caseId: checked.caseId, id: targetId, status });
    if (updated === 0) return { status: 409, body: { error: ERR_CONFLICT } };
    return { status: 200, body: { id: targetId, status } };
  } catch {
    return UNAVAILABLE;
  }
}

// Xóa bản nháp của ca: không kèm id dùng khi duyệt (0 dòng vẫn thành công); kèm id dùng cho nút Bỏ (0 dòng trả 409)
export async function deleteClaudeDraft({ user, caseId, id, store }) {
  const checked = guard(user, caseId);
  if (checked.error) return checked.error;

  const hasIdParam = id !== undefined && id !== null && id !== "";
  const targetId = hasIdParam ? parseDraftId(id) : undefined;
  if (hasIdParam && !targetId) return { status: 400, body: { error: ERR_INVALID_ID_OR_STATUS } };

  try {
    const deletedCount = await store.deleteDraft({ userId: user.id, caseId: checked.caseId, id: targetId });
    if (hasIdParam && deletedCount === 0) return { status: 409, body: { error: ERR_CONFLICT } };
    return { status: 200, body: { deletedCount } };
  } catch {
    return UNAVAILABLE;
  }
}
