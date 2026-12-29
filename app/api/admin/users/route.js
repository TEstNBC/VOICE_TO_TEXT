// API quản lý tài khoản nội bộ (/api/admin/users): tạo mới (POST) và đổi vai trò/thu hồi phiên (PATCH).
// Luôn kiểm tra CSRF/headers và quyền admin (401/403) TRƯỚC khi đọc body stream; luôn gắn Cache-Control: no-store.

import { NextResponse } from "next/server";
import "@/lib/admin/audit-persist";
import { getSessionUser } from "@/lib/session";
import {
  checkAdminAuth,
  readBoundedAdminJsonBody,
  validateAdminMutationHeaders,
} from "@/lib/admin/request-validator";
import { recordAdminAuditEvent } from "@/lib/admin/audit-memory";
import { createUserByAdmin, patchUserByAdmin } from "@/lib/admin/admin-service";

// Tạo JSON response luôn kèm Cache-Control: no-store để không lưu đệm dữ liệu quản trị
function jsonNoStore(body, status) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

// Chuỗi bảo vệ dùng chung cho POST và PATCH: kiểm tra headers -> kiểm quyền -> đọc body giới hạn -> xử lý nghiệp vụ
async function handleAdminMutation(request, targetLabel, handler) {
  try {
  const headerCheck = validateAdminMutationHeaders(request);
  if (!headerCheck.ok) {
    return jsonNoStore({ error: headerCheck.error }, headerCheck.status);
  }

  const user = await getSessionUser(request.headers);
  const authCheck = checkAdminAuth(user);
  if (!authCheck.ok) {
    if (authCheck.status === 403) {
      recordAdminAuditEvent({
        action: "Chặn thao tác quản trị tài khoản",
        actorEmail:
          typeof user?.email === "string" ? user.email : String(user?.id ?? "Không rõ"),
        targetLabel,
        detail: "Tài khoản không có quyền Quản trị viên (HTTP 403)",
        tone: "alert",
      });
    }
    return jsonNoStore({ error: authCheck.error }, authCheck.status);
  }

  const bodyCheck = await readBoundedAdminJsonBody(request);
  if (!bodyCheck.ok) {
    return jsonNoStore({ error: bodyCheck.error }, bodyCheck.status);
  }

  const result = await handler({ actor: user, body: bodyCheck.body });
  return jsonNoStore(result.body, result.status);
  } catch {
    // Lỗi bất ngờ: trả câu cố định, không lộ lỗi gốc và vẫn no-store
    return jsonNoStore({ error: "Không thể xử lý tài khoản lúc này." }, 503);
  }
}

// Tạo tài khoản nội bộ mới (chỉ Quản trị viên được phép)
export async function POST(request) {
  return handleAdminMutation(request, "POST /api/admin/users", createUserByAdmin);
}

// Đổi vai trò hoặc thu hồi phiên đăng nhập của tài khoản khác (chỉ Quản trị viên được phép)
export async function PATCH(request) {
  return handleAdminMutation(request, "PATCH /api/admin/users", patchUserByAdmin);
}
