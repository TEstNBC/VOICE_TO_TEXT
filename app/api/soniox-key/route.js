// API cấp khóa kết nối tạm thời Soniox (hoặc xác nhận chế độ Demo) cho bác sĩ đã đăng nhập.
// Nhận POST kèm JSON { caseId }; chặn CSRF, kiểm tra JSON chặt và luôn gắn Cache-Control: no-store.

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { issueSonioxKey, validateSonioxKeyRequest } from "@/lib/soniox/key-service";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

// Xử lý yêu cầu xin khóa tạm Soniox hoặc xác nhận chế độ Demo
export async function POST(request) {
  try {
    // Xác thực phiên và vai bác sĩ trước khi đọc JSON body để chặn khách lạ ép parse body
    const user = await getSessionUser(request.headers);
    if (!user || typeof user !== "object" || typeof user.id !== "string" || user.id.trim() === "") {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401, headers: NO_STORE_HEADERS });
    }
    if (user.role !== "doctor") {
      return NextResponse.json(
        { error: "Tài khoản này không có quyền ghi âm khám bệnh." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const validation = await validateSonioxKeyRequest(request);
    if (!validation.ok) {
      return NextResponse.json(validation.body, { status: validation.status, headers: NO_STORE_HEADERS });
    }

    const result = await issueSonioxKey({ user, caseId: validation.body.caseId });
    return NextResponse.json(result.body, { status: result.status, headers: NO_STORE_HEADERS });
  } catch {
    // Lỗi bất ngờ (phiên/DB/mạng): trả câu cố định, không lộ lỗi gốc và vẫn no-store
    return NextResponse.json(
      { error: "Không thể cấp khóa ghi âm lúc này." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}
