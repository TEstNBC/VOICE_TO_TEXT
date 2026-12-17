// Trang khu quản trị riêng (/admin): kiểm tra phiên và quyền canAccessAdmin ngay trên Server Component.
// Bọc AdminContent trong <Suspense> để tương thích cacheComponents: true của Next.js 16.

import { Suspense } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/session";
import { canAccessAdmin } from "@/lib/permissions";
import "@/lib/admin/audit-persist";
import { recordAdminAuditEvent } from "@/lib/admin/audit-memory";
import { queryAdminAuditEvents } from "@/lib/admin/admin-queries";
import { getAdminOverviewForUser } from "@/lib/admin/admin-service";
import LogoutButton from "@/components/auth/logout-button";
import AdminWorkspace from "@/components/admin/admin-workspace";

export const metadata = {
  title: "Khu quản trị · Trợ lý bác sĩ",
  description: "Quản lý tài khoản nội bộ, ma trận quyền và nhật ký truy cập.",
};

// Màn hình chặn 403 cho tài khoản không phải Quản trị viên (không nạp dữ liệu admin xuống client)
function AdminAccessDeniedView({ user }) {
  return (
    <div className="mx-auto flex w-[92%] max-w-md flex-1 items-center py-10">
      <section className="w-full min-w-0 rounded-2xl border border-alert-line bg-paper p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-full border border-alert-line bg-alert-soft px-2.5 py-1 text-xs font-semibold text-alert-ink">
            403 · Từ chối truy cập
          </span>
          <LogoutButton />
        </div>

        <h1 className="mt-4 text-lg font-bold text-ink">
          Khu vực chỉ dành cho Quản trị viên
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Tài khoản{" "}
          <span className="break-all font-semibold text-ink">{user.email}</span>{" "}
          không có quyền truy cập khu vực quản trị tài khoản và phân quyền
          (/admin).
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-paper transition-opacity hover:opacity-90"
          >
            ← Về bàn làm việc bác sĩ
          </Link>
        </div>
      </section>
    </div>
  );
}

// Thành phần đọc phiên trên server và chỉ truy vấn dữ liệu tổng quan khi đúng Quản trị viên
async function AdminContent() {
  const reqHeaders = await headers();
  const user = await getSessionUser(reqHeaders);

  if (!user) {
    redirect("/login");
  }

  // Chặn bác sĩ hoặc vai trò khác ngay trên server, ghi cảnh báo 403 và tuyệt đối không gọi getAdminOverviewForUser
  if (!canAccessAdmin(user)) {
    recordAdminAuditEvent({
      action: "access_denied",
      actorEmail: user.email || user.id,
      targetLabel: "GET /admin",
      detail: "Từ chối truy cập trang quản trị từ tài khoản không phải admin",
      tone: "alert",
    });
    return <AdminAccessDeniedView user={user} />;
  }

  const overviewResult = await getAdminOverviewForUser({
    actor: user,
    deps: { queryAdminAuditEvents },
  });
  const initialOverview =
    overviewResult.status === 200 ? overviewResult.body : null;
  const initialError =
    overviewResult.status === 200
      ? ""
      : (overviewResult.body?.error ?? "Không thể tải dữ liệu khu quản trị.");

  return (
    <AdminWorkspace
      currentUser={{
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      }}
      initialOverview={initialOverview}
      initialError={initialError}
    />
  );
}

// Khung trang /admin giữ <Suspense> ở ranh giới đọc headers/session trên server
export default function AdminPage() {
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-page">
      <Suspense
        fallback={
          <div className="mx-auto mt-8 w-[92%] max-w-md rounded-2xl border border-line bg-paper p-4 text-sm text-muted">
            Đang tải khu vực quản trị...
          </div>
        }
      >
        <AdminContent />
      </Suspense>
    </main>
  );
}
