"use client";

// Phân hệ Nhật ký truy cập (/admin): lọc và hiển thị dòng thời gian phiên đăng nhập, thao tác quản trị, cảnh báo 403.
// Chỉ hiển thị siêu dữ liệu an toàn (trình duyệt rút gọn, IP đã che), không lưu tên bệnh nhân hay nội dung khám.

import { useState } from "react";

const LOG_FILTERS = [
  { id: "all", label: "Tất cả" },
  { id: "session", label: "Phiên đăng nhập" },
  { id: "admin", label: "Thao tác quản trị" },
  { id: "security", label: "Cảnh báo 403" },
  { id: "mcp", label: "Connector Claude" },
];

const CATEGORY_LABELS = {
  session: "Phiên đăng nhập",
  admin: "Thao tác quản trị",
  security: "Cảnh báo 403",
  mcp: "Connector Claude",
};

// Định dạng thời gian ngắn gọn theo múi giờ Việt Nam
function formatTime(isoValue) {
  if (!isoValue) return "Chưa rõ thời gian";
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) return "Chưa rõ thời gian";
  return parsed.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Chọn màu chấm tròn dòng thời gian theo mức độ sự kiện
function getDotClass(tone) {
  if (tone === "alert") return "bg-danger";
  if (tone === "ok") return "bg-ok";
  return "bg-brand";
}

export default function AccessLogPanel({ logs }) {
  const [categoryFilter, setCategoryFilter] = useState("all");

  const filteredLogs = logs.filter(
    (entry) => categoryFilter === "all" || entry.category === categoryFilter
  );

  return (
    <section className="min-w-0 rounded-2xl border border-line bg-paper p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-base font-bold text-ink">Nhật ký truy cập &amp; phiên đăng nhập</h1>
          <p className="mt-0.5 text-xs text-muted">
            Tổng hợp 30 phiên đăng nhập gần nhất và thao tác quản trị mới nhất trên hệ thống.
          </p>
        </div>
        <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-ink">
          {filteredLogs.length} bản ghi
        </span>
      </div>

      <div className="mt-3 rounded-xl border border-ok/30 bg-ok-soft px-3.5 py-2.5 text-xs leading-relaxed text-ok-ink">
        Cam kết bảo mật: Nhật ký chỉ ghi siêu dữ liệu phiên và thao tác quản trị (IP đã che đoạn
        cuối), tuyệt đối không lưu mật khẩu, tên bệnh nhân hay nội dung ca khám.
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {LOG_FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setCategoryFilter(item.id)}
            className={`min-h-10 rounded-xl px-3 py-1.5 text-xs font-medium ${
              categoryFilter === item.id
                ? "bg-brand text-paper"
                : "border border-line bg-page text-ink"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {filteredLogs.length === 0 ? (
        <p className="mt-5 rounded-xl border border-line bg-page p-5 text-center text-xs text-muted">
          Chưa có sự kiện nào trong nhóm lọc này.
        </p>
      ) : (
        <ol className="mt-5 ml-2 space-y-4 border-l-2 border-line pl-4">
          {filteredLogs.map((entry) => {
            const roleText = entry.actorRole === "admin" ? "Quản trị viên" : "Bác sĩ";
            const badgeClass =
              entry.category === "security" || entry.category === "mcp"
                ? "border border-alert-line bg-alert-soft text-alert-ink"
                : entry.category === "session"
                  ? "bg-ok-soft text-ok-ink"
                  : "border border-brand-soft-line bg-brand-soft text-brand-ink";

            return (
              <li key={entry.id} className="relative min-w-0">
                <span
                  aria-hidden="true"
                  className={`absolute top-1.5 -left-[22px] h-2.5 w-2.5 rounded-full ring-4 ring-paper ${getDotClass(entry.tone)}`}
                />
                <div className="rounded-xl border border-line bg-page p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-ink">{entry.action}</p>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badgeClass}`}>
                      {CATEGORY_LABELS[entry.category] ?? "Hệ thống"}
                    </span>
                  </div>

                  <p className="mt-1 break-all text-xs text-muted">
                    <span className="font-medium text-ink">{entry.actorEmail}</span>
                    <span> · {roleText}</span>
                    <span> · {formatTime(entry.createdAt)}</span>
                  </p>

                  {entry.targetLabel || entry.detail ? (
                    <p className="mt-1 break-words text-xs text-muted">
                      {[entry.targetLabel, entry.detail].filter(Boolean).join(" · ")}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
