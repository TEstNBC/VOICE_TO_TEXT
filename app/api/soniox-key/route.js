// API cấp khóa kết nối tạm thời Soniox (hoặc xác nhận chế độ Demo) cho bác sĩ đã đăng nhập.
// Nhận POST kèm JSON { caseId }; chặn CSRF, kiểm tra JSON chặt và luôn gắn Cache-Control: no-store.

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import {
  issueSonioxKey,
  validateSonioxKeyRequest,
} from "@/lib/soniox/key-service";

// Xử lý yêu cầu xin khóa tạm Soniox hoặc xác nhận chế độ Demo
export async function POST(request) {
  const validation = await validateSonioxKeyRequest(request);
  if (!validation.ok) {
    return NextResponse.json(validation.body, {
      status: validation.status,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const user = await getSessionUser(request.headers);
  const result = await issueSonioxKey({
    user,
    caseId: validation.body.caseId,
  });

  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });
}
