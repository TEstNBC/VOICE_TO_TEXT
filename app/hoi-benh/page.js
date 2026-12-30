// Trang Hỏi bệnh (/hoi-benh), bước P1: nhân viên chọn ca rồi bệnh nhân trả lời câu hỏi mẫu bằng giọng nói.
// Bọc phần đọc phiên trong <Suspense> như app/page.js (cacheComponents của Next.js 16). Chưa lưu gì lên server.

import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/session";
import { buildLoginPath } from "@/lib/auth/safe-next-path";
import { listCasesForUser } from "@/lib/cases";
import HoiBenhApp from "@/components/hoi-benh/hoi-benh-app";

async function HoiBenhContent() {
  const user = await getSessionUser(await headers());
  if (!user) redirect(buildLoginPath("/hoi-benh"));

  if (user.role !== "doctor") {
    return (
      <section className="mx-auto mt-6 w-full max-w-md rounded-2xl border border-line bg-paper p-4 text-sm text-muted">
        Trang Hỏi bệnh chỉ dành cho tài khoản bác sĩ.
      </section>
    );
  }

  // Chỉ truyền mã ca và nhãn ngắn xuống client, không truyền cả bản ghi ca
  const result = listCasesForUser(user);
  const cases = (result.status === 200 ? (result.body.cases ?? []) : []).map((c) => ({
    id: c.id,
    label: `${c.id} · ${c.room} · ${c.visitTime}`,
  }));
  return <HoiBenhApp cases={cases} />;
}

export default function HoiBenhPage() {
  return (
    <main className="flex flex-1 flex-col bg-page">
      <Suspense
        fallback={
          <div className="mx-auto mt-6 w-full max-w-md rounded-2xl border border-line bg-paper p-4 text-sm text-muted">
            Đang tải...
          </div>
        }
      >
        <HoiBenhContent />
      </Suspense>
    </main>
  );
}
