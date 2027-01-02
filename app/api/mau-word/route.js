// API trả các phần của file mẫu Word gốc để trình duyệt vẽ tờ bệnh án. Chỉ có mẫu trống, không có dữ liệu ca khám.

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { checkOcrDoctorAuth } from "@/lib/ocr/ocr-service";
import { getBadtTemplateParts } from "@/lib/word-preview/template-parts";

// Lỗi và lời từ chối không được giữ lại trong bộ nhớ đệm
const NO_STORE = { "Cache-Control": "no-store" };
// Mẫu khoảng 1,4 MB và ít đổi: trình duyệt của bác sĩ được giữ 10 phút, proxy/CDN dùng chung thì không
const PRIVATE_CACHE = { "Cache-Control": "private, max-age=600", Vary: "Cookie" };

export async function GET(request) {
  try {
    const user = await getSessionUser(request.headers);
    const authError = checkOcrDoctorAuth(user, "xem mẫu bệnh án Word");
    if (authError) {
      return NextResponse.json(authError.body, { status: authError.status, headers: NO_STORE });
    }

    try {
      return NextResponse.json(await getBadtTemplateParts(), { headers: PRIVATE_CACHE });
    } catch {
      return NextResponse.json(
        { error: "Không đọc được file mẫu Word lúc này. Vui lòng thử lại." },
        { status: 500, headers: NO_STORE },
      );
    }
  } catch {
    // Lỗi bất ngờ (đọc phiên/DB): trả câu cố định, không lộ lỗi gốc và vẫn no-store
    return NextResponse.json(
      { error: "Không thể tải mẫu bệnh án Word lúc này." },
      { status: 503, headers: NO_STORE },
    );
  }
}
