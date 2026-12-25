// API trả về chi tiết một ca khám theo mã ca, kiểm tra quyền xem qua canViewCase.
// Luôn gắn Cache-Control: no-store để không lưu đệm dữ liệu ca khám.

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { getCaseForUser } from "@/lib/cases";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

// Xử lý GET /api/cases/[id]: xác thực phiên và kiểm quyền truy cập ca khám
export async function GET(request, context) {
  try {
    // Trong Next.js 16, context.params là Promise nên cần await
    const { id } = await context.params;
    const user = await getSessionUser(request.headers);
    const result = getCaseForUser(user, id);
    return NextResponse.json(result.body, { status: result.status, headers: NO_STORE_HEADERS });
  } catch {
    // Lỗi bất ngờ (đọc phiên/DB): trả câu cố định, không lộ lỗi gốc và vẫn no-store
    return NextResponse.json(
      { error: "Không thể tải ca khám lúc này." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
