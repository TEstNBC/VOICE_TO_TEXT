// API đọc phiếu xét nghiệm từ ảnh hoặc PDF (hỗ trợ Claude, Gemini hoặc chế độ Demo) và tự tính cờ bằng hàm thuần JS.
// Nhận POST multipart/form-data (caseId, file, redactedConfirmed); xác thực trước khi đọc body và gắn Cache-Control: no-store.

import { NextResponse } from "next/server";
import { checkAiApiMode } from "@/lib/ai/ai-api-mode";
import { getSessionUser } from "@/lib/session";
import {
  checkOcrDoctorAuth,
  readBoundedMultipartFormData,
  validateOcrRequestHeaders,
} from "@/lib/ocr/ocr-service";
import { readLabSheet } from "@/lib/labs/lab-service";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

// Xử lý yêu cầu đọc phiếu xét nghiệm theo đúng thứ tự: kiểm tra header/CSRF -> xác thực -> đọc body có giới hạn -> đọc phiếu
export async function POST(request) {
  try {
  // Bước A: chặn CSRF, kiểm tra multipart và Content-Length trước khi chạm vào session hoặc body
  const headerCheck = validateOcrRequestHeaders(request);
  if (!headerCheck.ok) {
    return NextResponse.json(headerCheck.body, {
      status: headerCheck.status,
      headers: NO_STORE_HEADERS,
    });
  }

  // Bước B: xác thực đăng nhập và vai bác sĩ trước khi đọc request.body để chống DoS
  const user = await getSessionUser(request.headers);
  const authError = checkOcrDoctorAuth(user, "đọc phiếu xét nghiệm");
  if (authError) {
    return NextResponse.json(authError.body, {
      status: authError.status,
      headers: NO_STORE_HEADERS,
    });
  }

  const apiModeError = checkAiApiMode(process.env, { fptOcr: "lab" });
  if (apiModeError) {
    return NextResponse.json(apiModeError.body, {
      status: apiModeError.status,
      headers: NO_STORE_HEADERS,
    });
  }

  // Bước C: đọc luồng multipart theo từng chunk với giới hạn 6MB và lấy trường file
  const formCheck = await readBoundedMultipartFormData(request, {
    fileField: "file",
  });
  if (!formCheck.ok) {
    return NextResponse.json(formCheck.body, {
      status: formCheck.status,
      headers: NO_STORE_HEADERS,
    });
  }

  const result = await readLabSheet({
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
      { error: "Không đọc được phiếu xét nghiệm lúc này, vui lòng thử lại." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}
