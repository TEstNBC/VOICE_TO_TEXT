// Trang chủ (/): đọc phiên đăng nhập trên server, phân quyền xem ca khám qua canViewCase và chọn giao diện theo vai trò.
// Bọc HomeContent trong <Suspense> để tương thích cacheComponents: true của Next.js 16.
// Việc sau sẽ thay listCasesForUser từ dữ liệu mẫu sang truy vấn PostgreSQL sau giai đoạn 1.

import { Suspense } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/session";
import { buildLoginPath } from "@/lib/auth/safe-next-path";
import { listCasesForUser } from "@/lib/cases";
import { buildReturnPath, pickInitialView } from "@/lib/doctor-initial-view";
import { isAgentChainEnabled } from "@/lib/agents/agent-run-service";
import { checkAiApiMode, isAiApiEnabled } from "@/lib/ai/ai-api-mode";
import { isFptOcrOnlyEnabled } from "@/lib/ai/fpt-ocr-mode";
import { listAvailableDraftProviders } from "@/lib/draft-providers";
import DoctorWorkspace from "@/components/doctor/doctor-workspace";
import LogoutButton from "@/components/auth/logout-button";

// Chuyển mã vai trò tài khoản sang nhãn tiếng Việt hiển thị trên giao diện
function getRoleLabel(role) {
  if (role === "admin") {
    return "Quản trị";
  }
  if (role === "doctor") {
    return "Bác sĩ";
  }
  return "Chưa xác định";
}

// Thành phần đọc phiên trên server, bọc trong Suspense để tương thích cacheComponents của Next.js 16
async function HomeContent({ searchParams }) {
  const reqHeaders = await headers();
  const user = await getSessionUser(reqHeaders);

  if (!user) {
    // Phiên hết hạn: về /login nhưng giữ ca/tab đã lọc để quay lại sau đăng nhập
    redirect(buildLoginPath(buildReturnPath(await searchParams)));
  }

  // Lấy danh sách ca được phép xem thông qua hàm dùng chung (chỉ kiểm quyền qua canViewCase)
  const casesResult = listCasesForUser(user);
  const visibleCases =
    casesResult.status === 200 ? (casesResult.body.cases ?? []) : [];

  if (user.role === "doctor") {
    // Lọc tham số ?ca=...&tab=claude theo mẫu mã ca và danh sách ca bác sĩ được phép xem
    const initialView = pickInitialView(await searchParams, visibleCases);
    // Đọc cờ bật chuỗi agent thử nghiệm ở server để không lộ process.env xuống client
    // Tắt API thì chuỗi agent chỉ còn dùng được ở chế độ giả, khớp với chốt chặn ở route
    const agentChainEnabled = isAgentChainEnabled(process.env) && !checkAiApiMode(process.env, { allowAgentMock: true });
    return (
      <DoctorWorkspace
        doctor={{
          id: user.id,
          name: user.name,
          email: user.email,
        }}
        cases={visibleCases}
        initialCaseId={initialView.caseId}
        initialTab={initialView.tab}
        agentChainEnabled={agentChainEnabled}
        aiApiEnabled={isAiApiEnabled(process.env)}
        // T106: mục 2/3 có thể bật riêng bằng FPT (FPT_OCR_ENABLED) khi các phần AI khác vẫn tắt
        ocrAiEnabled={isAiApiEnabled(process.env) || isFptOcrOnlyEnabled(process.env, "ocr")}
        labAiEnabled={isAiApiEnabled(process.env) || isFptOcrOnlyEnabled(process.env, "lab")}
        // T116: danh sách nhà cung cấp soạn nháp khả dụng (chỉ nhãn), đọc ở server
        draftProviders={listAvailableDraftProviders(process.env)}
      />
    );
  }

  const isAdmin = user.role === "admin";

  return (
    <div className="mx-auto w-full max-w-md min-w-0 px-4 py-6 sm:py-10">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-ink">Trợ lý bác sĩ</h1>
          <p className="mt-1 text-sm text-muted">
            Ghi chép và tổng hợp hồ sơ khám bằng giọng nói.
          </p>
        </div>
        <LogoutButton />
      </header>

      {/* Thông tin tài khoản đang đăng nhập */}
      <section className="mt-5 rounded-2xl border border-line bg-paper p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs text-muted">Tài khoản đang đăng nhập</p>
            <p className="mt-0.5 break-all text-sm font-semibold text-ink">
              {user.email}
            </p>
          </div>
          <span className="shrink-0 whitespace-nowrap rounded-full border border-brand-soft-line bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand-ink">
            {getRoleLabel(user.role)}
          </span>
        </div>
      </section>

      {/* Khu vực thông báo cho tài khoản quản trị hoặc vai trò không phải bác sĩ */}
      {isAdmin ? (
        <section className="mt-5 rounded-2xl border border-alert-line bg-alert-soft p-4">
          <h2 className="text-sm font-semibold text-alert-ink">
            Tài khoản quản trị
          </h2>
          <p className="mt-1 text-sm text-ink">
            Tài khoản quản trị chỉ quản trị tài khoản, không có quyền xem nội
            dung ca khám của bác sĩ.
          </p>
          <div className="mt-3">
            <Link
              href="/admin"
              className="inline-flex items-center justify-center rounded-xl bg-brand px-3.5 py-2 text-xs font-semibold text-paper transition-opacity hover:opacity-90"
            >
              Mở khu quản trị (/admin) →
            </Link>
          </div>
        </section>
      ) : (
        <section className="mt-5 rounded-2xl border border-line bg-paper p-4 text-sm text-muted">
          Tài khoản hiện tại chưa được cấp quyền bác sĩ để xem ca khám.
        </section>
      )}
    </div>
  );
}

// Khung trang chính giữ <Suspense> ở ranh giới đọc headers/session và searchParams trên server
export default function Home({ searchParams }) {
  return (
    <main className="flex flex-1 flex-col bg-page">
      <Suspense
        fallback={
          <div className="mx-auto mt-6 w-full max-w-md rounded-2xl border border-line bg-paper p-4 text-sm text-muted">
            Đang tải thông tin phiên...
          </div>
        }
      >
        <HomeContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
