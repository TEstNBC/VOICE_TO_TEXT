// API giám sát chuỗi agent cho quản trị viên (/api/admin/agent-monitor).
// Chặn 401/403 trước mọi truy vấn DB và luôn trả kèm header Cache-Control: no-store.

import { NextResponse } from "next/server";
import "@/lib/admin/audit-persist";
import { getSessionUser } from "@/lib/session";
import { getAgentMonitorForUser } from "@/lib/admin/agent-monitor-service";

// Trả về số liệu sức khỏe chuỗi agent A1..A5 và 20 lần chạy gần nhất
export async function GET(request) {
  try {
    const user = await getSessionUser(request.headers);
    const result = await getAgentMonitorForUser({ actor: user });
    return NextResponse.json(result.body, {
      status: result.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    // Lỗi đọc phiên/DB: trả câu cố định, không lộ lỗi gốc và vẫn no-store
    return NextResponse.json(
      { error: "Không thể tải dữ liệu giám sát chuỗi agent." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
