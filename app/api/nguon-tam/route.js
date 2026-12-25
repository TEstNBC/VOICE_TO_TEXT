// API kho lưu tạm 72 giờ cho Claude (/api/nguon-tam): GET xem metadata, POST gửi tệp, PUT lưu lời thoại, DELETE xóa cả ca.
// Thứ tự bảo vệ: kiểm header/CSRF (POST, PUT, DELETE) -> đăng nhập + vai bác sĩ -> đọc body giới hạn -> xử lý; luôn Cache-Control: no-store.

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import {
  checkOcrDoctorAuth,
  readBoundedMultipartFormData,
  validateOcrRequestHeaders,
} from "@/lib/ocr/ocr-service";
import {
  readBoundedAdminJsonBody,
  validateAdminMutationHeaders,
} from "@/lib/admin/request-validator";
import { TEMP_SOURCE_MAX_JSON_BYTES } from "@/lib/temp-sources/constants";
import { tempSourceStore } from "@/lib/temp-sources/temp-queries";
import {
  deleteTempSources,
  listTempSources,
} from "@/lib/temp-sources/temp-service";
import {
  saveTempFile,
  saveTempTranscript,
} from "@/lib/temp-sources/upload-service";

const AUTH_LABEL = "lưu tạm nguồn ca khám";
const UNAVAILABLE_BODY = {
  error: "Kho lưu tạm chưa dùng được lúc này, vui lòng thử lại sau.",
};

// Tạo phản hồi JSON luôn gắn Cache-Control: no-store để không lưu đệm dữ liệu khám
function jsonNoStore(body, status) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

// Chuỗi bảo vệ chung cho PUT và DELETE: kiểm header/CSRF -> xác thực bác sĩ -> đọc JSON giới hạn -> xử lý
async function handleJsonMutation(request, maxBytes, handler) {
  try {
    const headerCheck = validateAdminMutationHeaders(request, maxBytes);
    if (!headerCheck.ok) {
      return jsonNoStore({ error: headerCheck.error }, headerCheck.status);
    }

    const user = await getSessionUser(request.headers);
    const authError = checkOcrDoctorAuth(user, AUTH_LABEL);
    if (authError) return jsonNoStore(authError.body, authError.status);

    const bodyCheck = await readBoundedAdminJsonBody(request, maxBytes);
    if (!bodyCheck.ok) {
      return jsonNoStore({ error: bodyCheck.error }, bodyCheck.status);
    }

    const result = await handler({ user, body: bodyCheck.body, store: tempSourceStore });
    return jsonNoStore(result.body, result.status);
  } catch {
    return jsonNoStore(UNAVAILABLE_BODY, 503);
  }
}

// Liệt kê metadata các nguồn đang lưu tạm của một ca (không trả bytes)
export async function GET(request) {
  try {
    const user = await getSessionUser(request.headers);
    const caseId = new URL(request.url).searchParams.get("caseId");
    const result = await listTempSources({ user, caseId, store: tempSourceStore });
    return jsonNoStore(result.body, result.status);
  } catch {
    return jsonNoStore(UNAVAILABLE_BODY, 503);
  }
}

// Nhận một tệp ảnh ghi chú hoặc phiếu xét nghiệm (multipart/form-data, trường "file")
export async function POST(request) {
  try {
    const headerCheck = validateOcrRequestHeaders(request);
    if (!headerCheck.ok) {
      return jsonNoStore({ error: headerCheck.error }, headerCheck.status);
    }

    const user = await getSessionUser(request.headers);
    const authError = checkOcrDoctorAuth(user, AUTH_LABEL);
    if (authError) return jsonNoStore(authError.body, authError.status);

    const formCheck = await readBoundedMultipartFormData(request, { fileField: "file" });
    if (!formCheck.ok) {
      return jsonNoStore({ error: formCheck.error }, formCheck.status);
    }

    const result = await saveTempFile({ user, form: formCheck, store: tempSourceStore });
    return jsonNoStore(result.body, result.status);
  } catch {
    return jsonNoStore(UNAVAILABLE_BODY, 503);
  }
}

// Lưu lời trao đổi đã chuẩn hóa và che PII tồn dư (JSON tối đa 260 KB)
export async function PUT(request) {
  return handleJsonMutation(request, TEMP_SOURCE_MAX_JSON_BYTES, saveTempTranscript);
}

// Xóa toàn bộ nguồn tạm của chính bác sĩ cho một ca (JSON mặc định tối đa 16 KB)
export async function DELETE(request) {
  return handleJsonMutation(request, undefined, ({ user, body, store }) =>
    deleteTempSources({ user, caseId: body.caseId, store })
  );
}
