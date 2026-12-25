// API trả về danh sách ca khám mà người dùng hiện tại được phép xem (lọc qua canViewCase).
// Luôn gắn Cache-Control: no-store để không lưu đệm dữ liệu ca khám.

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { listCasesForUser } from "@/lib/cases";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

// Xử lý GET /api/cases: xác thực phiên và trả danh sách ca thuộc bác sĩ hiện tại
export async function GET(request) {
  try {
    const user = await getSessionUser(request.headers);
    const result = listCasesForUser(user);
    return NextResponse.json(result.body, { status: result.status, headers: NO_STORE_HEADERS });
  } catch {
    // Lỗi bất ngờ (đọc phiên/DB): trả câu cố định, không lộ lỗi gốc và vẫn no-store
    return NextResponse.json(
      { error: "Không thể tải danh sách ca khám lúc này." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
