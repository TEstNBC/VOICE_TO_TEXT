// API gộp thông tin từ 4 nguồn thành bản nháp hồ sơ có gắn nhãn nguồn từng dòng (Claude/Gemini hoặc Demo).
// Nhận POST application/json; chặn CSRF, xác thực vai bác sĩ trước khi đọc body, giới hạn stream <= 128KB và gắn Cache-Control: no-store.

import { NextResponse } from "next/server";
import { checkAiApiMode } from "@/lib/ai/ai-api-mode";
import { getSessionUser } from "@/lib/session";
import { checkOcrDoctorAuth } from "@/lib/ocr/ocr-service";
import { mergeCaseRecord } from "@/lib/merge/merge-service";
import {
  readBoundedJsonBody,
  validateMergeRequestHeaders,
} from "@/lib/merge/request-validator";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

// Trả về JSON kèm header Cache-Control: no-store cho mọi phản hồi
function jsonNoStore(body, status) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

// Xử lý POST /api/gop-ho-so theo đúng thứ tự: kiểm tra header/CSRF -> xác thực -> đọc JSON <= 128KB -> gộp hồ sơ
export async function POST(request) {
  try {
  const headerCheck = validateMergeRequestHeaders(request);
  if (!headerCheck.ok) {
    return jsonNoStore(headerCheck.body, headerCheck.status);
  }

  // Xác thực đăng nhập và vai bác sĩ trước khi chạm vào request.body
  const user = await getSessionUser(request.headers);
  const authError = checkOcrDoctorAuth(user, "gộp hồ sơ");
  if (authError) {
    return jsonNoStore(authError.body, authError.status);
  }

  const apiModeError = checkAiApiMode(process.env);
  if (apiModeError) {
    return jsonNoStore(apiModeError.body, apiModeError.status);
  }

  const bodyCheck = await readBoundedJsonBody(request);
  if (!bodyCheck.ok) {
    return jsonNoStore(bodyCheck.body, bodyCheck.status);
  }

  const result = await mergeCaseRecord({
    user,
    body: bodyCheck.body,
  });

  return jsonNoStore(result.body, result.status);
  } catch {
    // Lỗi bất ngờ: trả câu cố định, không lộ lỗi gốc và vẫn no-store
    return jsonNoStore({ error: "Không gộp được hồ sơ lúc này, vui lòng thử lại." }, 503);
  }
}
