// API bản nháp HSBA từ Claude (/api/nhap-claude): GET xem bản nháp, PATCH đánh dấu da_nhan, DELETE xóa bản nháp.
// Không có POST/PUT từ trình duyệt (chỉ connector ghi qua service ở T71), không phụ thuộc cờ API trả phí, luôn Cache-Control: no-store.

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { checkOcrDoctorAuth } from "@/lib/ocr/ocr-service";
import {
  readBoundedAdminJsonBody,
  validateAdminMutationHeaders,
} from "@/lib/admin/request-validator";
import { claudeDraftStore } from "@/lib/claude-draft/draft-queries";
import {
  deleteClaudeDraft,
  loadClaudeDraft,
  markClaudeDraft,
} from "@/lib/claude-draft/draft-service";

const AUTH_LABEL = "xem bản nháp từ Claude";
const UNAVAILABLE_BODY = {
  error: "Chưa xử lý được bản nháp từ Claude lúc này, vui lòng thử lại.",
};

// Tạo phản hồi JSON luôn gắn Cache-Control: no-store để không lưu đệm dữ liệu khám
function jsonNoStore(body, status) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

// Chuỗi bảo vệ chung cho PATCH và DELETE: kiểm header/CSRF -> đăng nhập + vai bác sĩ -> đọc JSON giới hạn -> xử lý
async function handleJsonMutation(request, handler) {
  try {
    const headerCheck = validateAdminMutationHeaders(request);
    if (!headerCheck.ok) {
      return jsonNoStore({ error: headerCheck.error }, headerCheck.status);
    }

    const user = await getSessionUser(request.headers);
    const authError = checkOcrDoctorAuth(user, AUTH_LABEL);
    if (authError) return jsonNoStore(authError.body, authError.status);

    const bodyCheck = await readBoundedAdminJsonBody(request);
    if (!bodyCheck.ok) {
      return jsonNoStore({ error: bodyCheck.error }, bodyCheck.status);
    }

    const result = await handler({ user, body: bodyCheck.body, store: claudeDraftStore });
    return jsonNoStore(result.body, result.status);
  } catch {
    return jsonNoStore(UNAVAILABLE_BODY, 503);
  }
}

// Lấy bản nháp Claude còn hạn (cho_duyet hoặc da_nhan) của một ca khám
export async function GET(request) {
  try {
    const user = await getSessionUser(request.headers);
    const caseId = new URL(request.url).searchParams.get("caseId");
    const result = await loadClaudeDraft({ user, caseId, store: claudeDraftStore });
    return jsonNoStore(result.body, result.status);
  } catch {
    return jsonNoStore(UNAVAILABLE_BODY, 503);
  }
}

// Đánh dấu bản nháp đã được đưa vào hồ sơ (kèm id để tránh đánh dấu nhầm bản mới Claude vừa ghi)
export async function PATCH(request) {
  return handleJsonMutation(request, ({ user, body, store }) =>
    markClaudeDraft({
      user,
      caseId: body.caseId,
      id: body.id,
      status: body.status,
      store,
    })
  );
}

// Xóa bản nháp của ca (kèm id khi bác sĩ bấm Bỏ; không kèm id khi duyệt xong ca khám)
export async function DELETE(request) {
  return handleJsonMutation(request, ({ user, body, store }) =>
    deleteClaudeDraft({
      user,
      caseId: body.caseId,
      id: body.id,
      store,
    })
  );
}
