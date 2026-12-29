// T116: xử lý yêu cầu POST /api/nhap-ai và /api/nhap-fpt (tách khỏi route để test được): CSRF -> đăng nhập + vai bác sĩ
// -> đọc JSON giới hạn 2KB -> composeDraftWithProvider. fixedProvider (đường /api/nhap-fpt) bỏ qua `provider` trong body.
// Luôn Cache-Control: no-store, lỗi là câu cố định.

import { readBoundedAdminJsonBody, validateAdminMutationHeaders } from "../admin/request-validator.js";
import { checkOcrDoctorAuth } from "../ocr/ocr-service.js";
import { composeDraftWithProvider } from "./draft-service.js";

const MAX_BODY_BYTES = 2 * 1024;
const NO_STORE = { "Cache-Control": "no-store" };
const UNAVAILABLE = "Chưa xử lý được bản nháp lúc này, vui lòng thử lại.";

function reply(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...NO_STORE, "content-type": "application/json" },
  });
}

// getUser(headers) và các kho được truyền vào để route gắn đồ thật, test gắn đồ giả
export async function handleDraftRequest(
  request,
  { getUser, tempStore, draftStore, env = process.env, fetchImpl, fixedProvider = null }
) {
  try {
    const headerCheck = validateAdminMutationHeaders(request, MAX_BODY_BYTES);
    if (!headerCheck.ok) return reply({ error: headerCheck.error }, headerCheck.status);

    const user = await getUser(request.headers);
    const authError = checkOcrDoctorAuth(user, "soạn nháp bằng AI");
    if (authError) return reply(authError.body, authError.status);

    const bodyCheck = await readBoundedAdminJsonBody(request, MAX_BODY_BYTES);
    if (!bodyCheck.ok) return reply({ error: bodyCheck.error }, bodyCheck.status);

    const result = await composeDraftWithProvider({
      user,
      caseId: bodyCheck.body.caseId,
      provider: fixedProvider ?? bodyCheck.body.provider,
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
