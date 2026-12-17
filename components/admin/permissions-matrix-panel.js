"use client";

// Phân hệ Ma trận quyền (/admin): hiển thị chính xác quy tắc phân quyền fail-closed của GĐ1.
// Chỉ đọc (khóa bảo mật), hỗ trợ chọn góc nhìn theo vai trò và hiển thị gọn từ 360px đến Desktop.

import { useState } from "react";

const ROLE_VIEWS = [
  { id: "all", label: "Tất cả vai trò" },
  { id: "doctor", label: "Bác sĩ" },
  { id: "admin", label: "Quản trị viên" },
];

const PERM_FIELDS = [
  { key: "view", label: "Xem" },
  { key: "edit", label: "Sửa" },
  { key: "approve", label: "Duyệt" },
];

// Hiển thị nhãn Có / Chặn thống nhất cho từng ô quyền Xem, Sửa, Duyệt
function PermissionBadge({ allowed, prefix = "" }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
        allowed
          ? "bg-ok-soft text-ok-ink"
          : "border border-alert-line bg-alert-soft text-alert-ink"
      }`}
    >
      {prefix ? <span>{prefix}:</span> : null}
      <span>{allowed ? "✓ Có" : "✕ Chặn"}</span>
    </span>
  );
}

// Hiển thị giá trị 1 cột quyền (view / edit / approve) theo góc nhìn đang chọn
function MatrixCell({ row, field, roleView }) {
  if (roleView === "doctor") return <PermissionBadge allowed={Boolean(row.doctor?.[field])} />;
  if (roleView === "admin") return <PermissionBadge allowed={Boolean(row.admin?.[field])} />;
  return (
    <div className="flex flex-wrap gap-1">
      <PermissionBadge prefix="BS" allowed={Boolean(row.doctor?.[field])} />
      <PermissionBadge prefix="QT" allowed={Boolean(row.admin?.[field])} />
    </div>
  );
}

export default function PermissionsMatrixPanel({ matrix }) {
  const [roleView, setRoleView] = useState("all");

  return (
    <section className="min-w-0 rounded-2xl border border-line bg-paper p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-base font-bold text-ink">Ma trận phân quyền hệ thống</h1>
          <p className="mt-0.5 text-xs text-muted">
            Khớp tuyệt đối với hàm kiểm quyền dùng chung canViewCase và canAccessAdmin trên máy chủ.
          </p>
        </div>
        <span className="rounded-full bg-ok-soft px-2.5 py-1 text-[11px] font-semibold text-ok-ink">
          Fail-closed · Khóa bảo mật GĐ1
        </span>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {ROLE_VIEWS.map((view) => (
          <button
            key={view.id}
            type="button"
            onClick={() => setRoleView(view.id)}
            className={`rounded-xl px-3 py-1.5 text-xs font-medium ${
              roleView === view.id
                ? "bg-brand text-paper"
                : "border border-line bg-page text-ink"
            }`}
          >
            {view.label}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-3 sm:hidden">
        {matrix.map((row) => (
          <article key={row.id} className="rounded-xl border border-line bg-page p-3.5">
            <h2 className="text-xs font-semibold text-ink">{row.label}</h2>
            <p className="mt-1 text-[11px] text-muted">{row.note}</p>
            <div className="mt-3 grid gap-2 text-[11px]">
              {PERM_FIELDS.map((item) => (
                <div key={item.key} className="flex flex-wrap items-center justify-between gap-1">
                  <span className="font-medium text-muted">{item.label}:</span>
                  <MatrixCell row={row} field={item.key} roleView={roleView} />
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>

      <div className="mt-4 hidden sm:block">
        <table className="w-full table-fixed border-collapse text-left">
          <thead>
            <tr className="border-b border-line bg-page text-[11px] text-muted">
              <th className="w-[46%] px-3 py-2.5 font-semibold">Chức năng</th>
              {PERM_FIELDS.map((item) => (
                <th key={item.key} className="w-[18%] px-3 py-2.5 font-semibold">
                  {item.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.map((row) => (
              <tr key={row.id} className="border-b border-line last:border-b-0">
                <td className="px-3 py-3 align-top">
                  <p className="text-xs font-semibold text-ink">{row.label}</p>
                  <p className="mt-0.5 text-[11px] text-muted">{row.note}</p>
                </td>
                {PERM_FIELDS.map((item) => (
                  <td key={item.key} className="px-3 py-3 align-top">
                    <MatrixCell row={row} field={item.key} roleView={roleView} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 rounded-xl border border-brand-soft-line bg-brand-soft p-3.5 text-xs leading-relaxed text-brand-ink">
        Bảng phân quyền ở chế độ chỉ đọc trong giai đoạn 1 để ngăn cấu hình nhầm mở quyền cho Quản
        trị viên xem ca khám hoặc cho Bác sĩ xem ca của bác sĩ khác.
      </div>
    </section>
  );
}
