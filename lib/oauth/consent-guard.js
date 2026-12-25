// Middleware chặn cấp quyền OAuth connector ở phía server nếu tài khoản không phải bác sĩ.
// Ghi một dòng nhật ký quản trị category "mcp" (tuyệt đối không ghi scope, query, token hay client_id).

import { randomUUID } from "node:crypto";
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { persistAuditEvent } from "../admin/audit-persist.js";
import { decideConnectorConsent } from "./consent-policy.js";

// Tạo hook before cho Better Auth (cho phép truyền dep giả trong unit test)
export function createConnectorConsentGuard({
  readSession = getSessionFromCtx,
  writeAudit = persistAuditEvent,
} = {}) {
  return createAuthMiddleware(async (ctx) => {
    if (ctx.path !== "/oauth2/consent") {
      return;
    }

    const session = await readSession(ctx);
    const user = session?.user ?? null;
    // Chưa đăng nhập: để Better Auth tự trả 401, KHÔNG ghi nhật ký (tránh kẻ lạ làm ngập nhật ký bằng dòng giả)
    if (!user) {
      return;
    }
    const decision = decideConnectorConsent(user);

    if (decision.allow) {
      return;
    }

    const actorEmail =
      typeof user?.email === "string" && user.email.trim()
        ? user.email.trim()
        : "Chưa đăng nhập";
    const actorRole =
      typeof user?.role === "string" && user.role.trim()
        ? user.role.trim()
        : "unknown";

    // Ghi vết quản trị khi chặn cấp quyền; không ghi bất kỳ tham số OAuth nào
    await writeAudit({
      id: `mcp_${Date.now()}_${randomUUID().slice(0, 8)}`,
      category: "mcp",
      tone: "alert",
      action: "Chặn cấp quyền connector",
      actorEmail,
      actorRole,
    });

    // Ép accept = false để Better Auth tự trả redirect access_denied chuẩn OAuth 2.1
    return {
      context: {
        body: {
          ...(ctx.body && typeof ctx.body === "object" ? ctx.body : {}),
          accept: false,
        },
      },
    };
  });
}

export const connectorConsentGuard = createConnectorConsentGuard();
