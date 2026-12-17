// API trả về danh sách ca khám mà người dùng hiện tại được phép xem (lọc qua canViewCase).
// Luôn gắn Cache-Control: no-store để không lưu đệm dữ liệu ca khám.

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { listCasesForUser } from "@/lib/cases";

// Xử lý GET /api/cases: xác thực phiên và trả danh sách ca thuộc bác sĩ hiện tại
export async function GET(request) {
  const user = await getSessionUser(request.headers);
  const result = listCasesForUser(user);
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });
}
