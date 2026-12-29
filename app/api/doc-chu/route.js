// API đọc chữ viết tay từ ảnh ghi chú (hỗ trợ Claude, Gemini, FPT.AI hoặc chế độ Demo).
// Nhận POST multipart/form-data (caseId, image, redactedConfirmed); xác thực trước khi đọc body và gắn Cache-Control: no-store.

import { NextResponse } from "next/server";
import { checkAiApiMode } from "@/lib/ai/ai-api-mode";
import { getSessionUser } from "@/lib/session";
import {
  checkOcrDoctorAuth,
  readBoundedMultipartFormData,
  recognizeHandwriting,
  validateOcrRequestHeaders,
} from "@/lib/ocr/ocr-service";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

// Xử lý yêu cầu đọc chữ viết tay cho ca khám đang mở theo đúng thứ tự header -> auth -> đọc body có giới hạn
export async function POST(request) {
  try {
  // Bước A: chặn CSRF, kiểm tra multipart và Content-Length trước khi chạm vào session/body
  const headerCheck = validateOcrRequestHeaders(request);
  if (!headerCheck.ok) {
    return NextResponse.json(headerCheck.body, {
      status: headerCheck.status,
      headers: NO_STORE_HEADERS,
    });
  }

  // Bước B: xác thực đăng nhập và vai bác sĩ trước khi đọc request.body để chống DoS từ khách lạ
  const user = await getSessionUser(request.headers);
  const authError = checkOcrDoctorAuth(user);
  if (authError) {
    return NextResponse.json(authError.body, {
      status: authError.status,
      headers: NO_STORE_HEADERS,
    });
  }

  const apiModeError = checkAiApiMode(process.env, { fptOcr: "ocr" });
  if (apiModeError) {
    return NextResponse.json(apiModeError.body, {
      status: apiModeError.status,
      headers: NO_STORE_HEADERS,
    });
  }

  // Bước C: đọc luồng multipart có giới hạn dung lượng theo từng chunk
  const formCheck = await readBoundedMultipartFormData(request);
  if (!formCheck.ok) {
    return NextResponse.json(formCheck.body, {
      status: formCheck.status,
      headers: NO_STORE_HEADERS,
    });
  }

  const result = await recognizeHandwriting({
    user,
    caseId: formCheck.caseId,
    file: formCheck.file,
    redactedConfirmed: formCheck.redactedConfirmed,
  });

  return NextResponse.json(result.body, {
    status: result.status,
    headers: NO_STORE_HEADERS,
  });
  } catch {
    // Lỗi bất ngờ: trả câu cố định, không lộ lỗi gốc và vẫn no-store
    return NextResponse.json(
      { error: "Không đọc được chữ viết tay lúc này, vui lòng thử lại." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}
