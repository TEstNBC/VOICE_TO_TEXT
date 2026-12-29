// API xuất hồ sơ đã bác sĩ duyệt & ký ra file Word (.docx) ngay trên RAM, không ghi đĩa và không log nội dung khám.
// Nhận POST application/json; chặn CSRF, xác thực vai bác sĩ trước khi đọc body, giới hạn <= 128KB và gắn Cache-Control: no-store.

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { checkOcrDoctorAuth } from "@/lib/ocr/ocr-service";
import {
  readBoundedJsonBody,
  validateMergeRequestHeaders,
} from "@/lib/merge/request-validator";
import { DOCX_MIME_TYPE } from "@/lib/word-export/constants";
import { exportApprovedCaseDocx } from "@/lib/word-export/export-service";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

// Trả về JSON lỗi kèm header Cache-Control: no-store
function jsonNoStore(body, status) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

// Xử lý POST /api/xuat-word theo thứ tự: kiểm tra CSRF/header -> xác thực bác sĩ -> đọc JSON <= 128KB -> tạo .docx
export async function POST(request) {
  try {
  const headerCheck = validateMergeRequestHeaders(request);
  if (!headerCheck.ok) {
    return jsonNoStore(headerCheck.body, headerCheck.status);
  }

  // Xác thực đăng nhập và vai bác sĩ trước khi chạm vào request.body
  const user = await getSessionUser(request.headers);
  const authError = checkOcrDoctorAuth(user, "xuất hồ sơ Word");
  if (authError) {
    return jsonNoStore(authError.body, authError.status);
  }

  const bodyCheck = await readBoundedJsonBody(request);
  if (!bodyCheck.ok) {
    return jsonNoStore(bodyCheck.body, bodyCheck.status);
  }

  const result = await exportApprovedCaseDocx({
    user,
    body: bodyCheck.body,
  });

  if (result.status !== 200) {
    return jsonNoStore(result.body, result.status);
  }

  return new NextResponse(result.buffer, {
    status: 200,
    headers: {
      "Content-Type": DOCX_MIME_TYPE,
      "Content-Disposition": `attachment; filename="${result.filename}"`,
      "Cache-Control": "no-store",
    },
  });
  } catch {
    // Lỗi bất ngờ: trả câu cố định, không lộ lỗi gốc và vẫn no-store
    return jsonNoStore({ error: "Không xuất được hồ sơ Word lúc này, vui lòng thử lại." }, 503);
  }
}
