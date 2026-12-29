// API lưu/mở/xóa văn bản chữ viết tay của bác sĩ (/api/ghi-chu-viet-tay): PUT lưu, GET mở (?caseId=), DELETE xóa.
// Thứ tự: CSRF/headers (với PUT, DELETE) -> đăng nhập + vai bác sĩ -> đọc body giới hạn -> quyền xem ca; luôn Cache-Control: no-store.

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { checkOcrDoctorAuth } from "@/lib/ocr/ocr-service";
import {
  readBoundedAdminJsonBody,
  validateAdminMutationHeaders,
} from "@/lib/admin/request-validator";
import { NOTE_MAX_BODY_BYTES } from "@/lib/handwriting-notes/constants";
import { handwritingNoteStore } from "@/lib/handwriting-notes/notes-queries";
import {
  deleteHandwritingNote,
  loadHandwritingNote,
  saveHandwritingNote,
} from "@/lib/handwriting-notes/notes-service";

// Tạo phản hồi JSON luôn kèm Cache-Control: no-store để trình duyệt không lưu đệm văn bản khám
function jsonNoStore(body, status) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

// Chuỗi bảo vệ chung cho PUT và DELETE: headers -> quyền bác sĩ -> đọc body JSON -> xử lý nghiệp vụ
async function handleMutation(request, handler) {
  try {
  const headerCheck = validateAdminMutationHeaders(request, NOTE_MAX_BODY_BYTES);
  if (!headerCheck.ok) return jsonNoStore({ error: headerCheck.error }, headerCheck.status);

  const user = await getSessionUser(request.headers);
  const authError = checkOcrDoctorAuth(user, "lưu ghi chú viết tay");
  if (authError) return jsonNoStore(authError.body, authError.status);

  const bodyCheck = await readBoundedAdminJsonBody(request, NOTE_MAX_BODY_BYTES);
  if (!bodyCheck.ok) return jsonNoStore({ error: bodyCheck.error }, bodyCheck.status);

  const result = await handler({ user, body: bodyCheck.body, store: handwritingNoteStore });
  return jsonNoStore(result.body, result.status);
  } catch {
    // Lỗi bất ngờ: trả câu cố định, không lộ lỗi gốc và vẫn no-store
    return jsonNoStore({ error: "Chưa lưu hoặc mở được bản ghi lúc này, vui lòng thử lại." }, 503);
  }
}

// Mở bản đã lưu của bác sĩ cho một ca
export async function GET(request) {
  try {
    const user = await getSessionUser(request.headers);
    const caseId = new URL(request.url).searchParams.get("caseId");
    const result = await loadHandwritingNote({ user, caseId, store: handwritingNoteStore });
    return jsonNoStore(result.body, result.status);
  } catch {
    // Lỗi bất ngờ: trả câu cố định, không lộ lỗi gốc và vẫn no-store
    return jsonNoStore({ error: "Chưa lưu hoặc mở được bản ghi lúc này, vui lòng thử lại." }, 503);
  }
}

// Lưu (ghi đè) văn bản chữ viết tay cho một ca
export async function PUT(request) {
  return handleMutation(request, saveHandwritingNote);
}

// Xóa bản đã lưu cho một ca
export async function DELETE(request) {
  return handleMutation(request, deleteHandwritingNote);
}
