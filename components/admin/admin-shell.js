"use client";

// Khung giao diện khu quản trị (/admin) lấy cảm hứng từ docs/06-design/phong-kham-demo.html.
// Hỗ trợ Desktop (sidebar cố định 240px) và Mobile 360px (drawer + topbar gọn), nội dung co giãn tỉ lệ %.

import { useState } from "react";
import Link from "next/link";
import LogoutButton from "@/components/auth/logout-button";

const NAV_ITEMS = [
  { id: "accounts", icon: "◉", label: "Tài khoản & Phiên" },
  { id: "permissions", icon: "▣", label: "Ma trận quyền" },
  { id: "logs", icon: "◷", label: "Nhật ký truy cập" },
  { id: "agents", icon: "◈", label: "Giám sát agent" },
];

// Lấy tối đa 2 chữ cái đầu từ tên tài khoản để hiển thị trong avatar
function getInitials(name, email) {
  const source = (name || email || "QT").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  return parts.length >= 2
    ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
    : source.slice(0, 2).toUpperCase();
}

export default function AdminShell({ currentUser, activeTab, onSelectTab, stats, isRefreshing, onRefresh, children }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const activeItem = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];
  const statCards = [
    { label: "Tổng tài khoản", value: stats?.totalUsers ?? 0, note: "Nội bộ cơ sở 01" },
    { label: "Bác sĩ", value: stats?.doctorCount ?? 0, note: "Chỉ xem ca được phân công" },
    { label: "Quản trị viên", value: stats?.adminCount ?? 0, note: "Không truy cập ca khám" },
    { label: "Phiên hoạt động", value: stats?.activeSessionCount ?? 0, note: "Đang còn hiệu lực" },
  ];

  // Chọn phân hệ và tự đóng ngăn kéo menu trên màn hình di động
  function handlePickTab(tabId) {
    onSelectTab(tabId);
    setDrawerOpen(false);
  }

  return (
    <div className="min-h-dvh bg-page lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      {drawerOpen ? (
        <button
          type="button"
          aria-label="Đóng danh mục điều hướng"
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 z-30 bg-ink/40 lg:hidden"
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[240px] flex-col gap-5 border-r border-line bg-paper px-4 py-5 transition-transform lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0 ${
          drawerOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand text-sm font-bold text-paper">
              ✚
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-ink">Phòng khám An Tâm</p>
              <p className="truncate text-xs text-muted">Quản trị hệ thống</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Đóng menu"
            className="min-h-10 rounded-lg border border-line px-2 py-1 text-xs text-muted lg:hidden"
          >
            ✕
          </button>
        </div>

        <nav aria-label="Danh mục khu quản trị" className="grid gap-1">
          <p className="px-2.5 pb-1 text-xs font-semibold tracking-wider text-muted uppercase">
            Khu quản trị (/admin)
          </p>
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handlePickTab(item.id)}
              className={`min-h-10 flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs transition-colors ${
                item.id === activeTab
                  ? "border border-brand-soft-line bg-brand-soft font-semibold text-brand-ink"
                  : "border border-transparent text-ink hover:bg-page"
              }`}
            >
              <span className="w-4 text-center">{item.icon}</span>
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="mt-auto grid gap-3">
          <div className="rounded-xl border border-alert-line bg-alert-soft p-3 text-xs leading-relaxed text-alert-ink">
            <p className="font-semibold">Quản trị viên không truy cập ca khám</p>
            <p className="mt-1 text-ink">
              Phân tách tuyệt đối quyền quản trị tài khoản với dữ liệu bệnh án bác sĩ.
            </p>
          </div>
          <div className="flex items-center gap-2.5 border-t border-line pt-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-avatar-bg text-xs font-bold text-avatar-ink">
              {getInitials(currentUser?.name, currentUser?.email)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-ink">{currentUser?.name}</p>
              <p className="truncate text-xs text-muted">{currentUser?.email}</p>
            </div>
          </div>
          <Link
            href="/"
            className="rounded-xl border border-line bg-page px-3 py-2 text-center text-xs font-medium text-ink transition-colors hover:bg-brand-soft"
          >
            ← Về trang tổng quan
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-20 border-b border-line bg-paper/95 backdrop-blur-xs">
          <div className="mx-auto flex w-[94%] max-w-[1360px] flex-wrap items-center justify-between gap-2 py-3 sm:w-[92%] xl:w-[90%]">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="shrink-0 min-h-10 rounded-xl border border-line bg-paper px-2.5 py-2 text-xs font-semibold text-ink lg:hidden"
              >
                ☰ Danh mục
              </button>
              <div className="min-w-0 text-xs text-muted">
                <span>Quản trị / </span>
                <strong className="font-semibold text-ink">{activeItem.label}</strong>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing}
                className="min-h-10 shrink-0 rounded-xl border border-line bg-paper px-3 py-2 text-xs font-semibold text-ink transition-opacity disabled:opacity-60"
              >
                {isRefreshing ? "Đang tải..." : "↻ Làm mới"}
              </button>
              <LogoutButton />
            </div>
          </div>
        </header>

        <div className="mx-auto w-[94%] max-w-[1360px] min-w-0 py-5 sm:w-[92%] sm:py-7 xl:w-[90%]">
          <section className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
            {statCards.map((card) => (
              <div key={card.label} className="min-w-0 rounded-2xl border border-line bg-paper p-3.5 sm:p-4">
                <p className="text-xs font-medium break-words text-muted sm:truncate">{card.label}</p>
                <p className="mt-2 text-2xl font-bold text-ink">{card.value}</p>
                <p className="mt-1 text-xs break-words text-muted sm:truncate">{card.note}</p>
              </div>
            ))}
          </section>
          {children}
        </div>
      </div>
    </div>
  );
}
