// T114: xử lý yêu cầu POST /api/nhap-fpt (tách khỏi route để test được): CSRF -> đăng nhập + vai bác sĩ -> cờ ->
// đọc JSON giới hạn 2KB -> composeDraftWithFpt. Luôn Cache-Control: no-store, lỗi là câu cố định.

import { readBoundedAdminJsonBody, validateAdminMutationHeaders } from "../admin/request-validator.js";
import { checkOcrDoctorAuth } from "../ocr/ocr-service.js";
import { composeDraftWithFpt } from "./fpt-draft-service.js";
import { FPT_DRAFT_DISABLED_ERROR, isFptDraftEnabled } from "./fpt-draft-mode.js";

const MAX_BODY_BYTES = 2 * 1024;
const NO_STORE = { "Cache-Control": "no-store" };
const UNAVAILABLE = "Chưa xử lý được bản nháp từ FPT lúc này, vui lòng thử lại.";

function reply(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...NO_STORE, "content-type": "application/json" },
  });
}

// getUser(headers) và các kho được truyền vào để route gắn đồ thật, test gắn đồ giả
export async function handleFptDraftRequest(request, { getUser, tempStore, draftStore, env = process.env, fetchImpl }) {
  try {
    const headerCheck = validateAdminMutationHeaders(request, MAX_BODY_BYTES);
    if (!headerCheck.ok) return reply({ error: headerCheck.error }, headerCheck.status);

    const user = await getUser(request.headers);
    const authError = checkOcrDoctorAuth(user, "soạn nháp bằng FPT");
    if (authError) return reply(authError.body, authError.status);
    if (!isFptDraftEnabled(env)) return reply({ error: FPT_DRAFT_DISABLED_ERROR }, 403);

    const bodyCheck = await readBoundedAdminJsonBody(request, MAX_BODY_BYTES);
    if (!bodyCheck.ok) return reply({ error: bodyCheck.error }, bodyCheck.status);

    const result = await composeDraftWithFpt({
      user,
      caseId: bodyCheck.body.caseId,
      tempStore,
      draftStore,
      env,
      fetchImpl,
    });
    return reply(result.body, result.status);
  } catch {
    return reply({ error: UNAVAILABLE }, 503);
  }
}
