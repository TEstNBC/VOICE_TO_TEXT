// API đọc tổng quan khu quản trị (/api/admin/overview): thống kê, tài khoản, ma trận quyền và nhật ký.
// Chặn 401/403 trước mọi truy vấn DB và luôn trả kèm header Cache-Control: no-store.

import { NextResponse } from "next/server";
import "@/lib/admin/audit-persist";
import { getSessionUser } from "@/lib/session";
import { queryAdminAuditEvents } from "@/lib/admin/audit-queries";
import { getAdminOverviewForUser } from "@/lib/admin/admin-service";

// Trả về dữ liệu tổng quan khu quản trị cho tài khoản có vai trò admin
export async function GET(request) {
  try {
    const user = await getSessionUser(request.headers);
    const result = await getAdminOverviewForUser({
      actor: user,
      deps: { queryAdminAuditEvents },
    });
    return NextResponse.json(result.body, {
      status: result.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    // Lỗi bất ngờ: trả câu cố định, không lộ lỗi gốc và vẫn no-store
    return NextResponse.json(
      { error: "Không thể tải tổng quan quản trị lúc này." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
