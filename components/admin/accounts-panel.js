"use client";

// Phân hệ Tài khoản & Phiên: tìm kiếm, lọc vai trò, thao tác đổi vai trò/thu hồi phiên và biểu mẫu cấp tài khoản.
// Co giãn 1 cột (100%) trên Mobile 360px và 2 cột tỉ lệ 58% : 42% trên màn hình lớn.

import { useState } from "react";
import CreateAccountForm from "./create-account-form";

const ROLE_FILTERS = [
  { id: "all", label: "Tất cả" },
  { id: "doctor", label: "Bác sĩ" },
  { id: "admin", label: "Quản trị viên" },
];

// Nhóm nút thao tác cho từng tài khoản (khóa cứng với tài khoản đang đăng nhập)
function AccountRowActions({ item, busyUserId, onChangeRole, onRevokeSessions }) {
  const isLocked = item.isCurrentUser || busyUserId === item.id;
  const nextRole = item.role === "admin" ? "doctor" : "admin";
  const nextRoleLabel = item.role === "admin" ? "Chuyển sang Bác sĩ" : "Chuyển sang Quản trị";
  return (
    <div className="flex flex-wrap gap-1.5">
      <button
        type="button"
        disabled={isLocked}
        onClick={() => onChangeRole(item, nextRole)}
        title={item.isCurrentUser ? "Không thể tự đổi vai trò của chính mình" : nextRoleLabel}
        className="rounded-lg border border-line bg-paper px-2.5 py-1.5 text-[11px] font-medium text-ink transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
      >
        {nextRoleLabel}
      </button>
      <button
        type="button"
        disabled={isLocked}
        onClick={() => onRevokeSessions(item)}
        title={item.isCurrentUser ? "Không thể tự thu hồi phiên đang đăng nhập" : "Thu hồi toàn bộ phiên"}
        className="rounded-lg border border-alert-line bg-alert-soft px-2.5 py-1.5 text-[11px] font-medium text-alert-ink transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
      >
        Thu hồi phiên
      </button>
    </div>
  );
}

// Hiển thị tên, badge "Bạn" và email của một tài khoản
function AccountIdentity({ item }) {
  return (
    <div className="min-w-0">
      <p className="break-words text-xs font-semibold text-ink">
        {item.name}
        {item.isCurrentUser ? (
          <span className="ml-1.5 rounded-full bg-ok-soft px-2 py-0.5 text-[10px] font-semibold text-ok-ink">
            Bạn
          </span>
        ) : null}
      </p>
      <p className="mt-0.5 break-all text-[11px] text-muted">{item.email}</p>
    </div>
  );
}

// Bảng quản lý tài khoản nội bộ: tìm kiếm, lọc theo vai trò và thao tác quản trị
export default function AccountsPanel({ users, busyUserId, isCreating, onCreateUser, onChangeRole, onRevokeSessions }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredUsers = users.filter((item) => {
    const matchesRole = roleFilter === "all" || item.role === roleFilter;
    const matchesQuery =
      !normalizedQuery ||
      item.name.toLowerCase().includes(normalizedQuery) ||
      item.email.toLowerCase().includes(normalizedQuery);
    return matchesRole && matchesQuery;
  });

  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <section className="min-w-0 rounded-2xl border border-line bg-paper p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-base font-bold text-ink">Danh sách tài khoản nội bộ</h1>
            <p className="mt-0.5 text-xs text-muted">
              Quản lý vai trò Bác sĩ / Quản trị viên và thu hồi phiên đăng nhập.
            </p>
          </div>
          <span className="rounded-full bg-brand-soft px-2.5 py-1 text-[11px] font-semibold text-brand-ink">
            {filteredUsers.length} tài khoản
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Tìm theo họ tên hoặc email..."
            aria-label="Tìm kiếm tài khoản"
            className="w-full min-w-0 rounded-xl border border-line bg-paper px-3 py-2 text-xs text-ink outline-none focus:border-brand sm:flex-1"
          />
          <div className="flex flex-wrap gap-1">
            {ROLE_FILTERS.map((filterItem) => (
              <button
                key={filterItem.id}
                type="button"
                onClick={() => setRoleFilter(filterItem.id)}
                className={`rounded-xl px-2.5 py-2 text-xs font-medium ${
                  roleFilter === filterItem.id
                    ? "bg-brand text-paper"
                    : "border border-line bg-page text-ink"
                }`}
              >
                {filterItem.label}
              </button>
            ))}
          </div>
        </div>

        {filteredUsers.length === 0 ? (
          <p className="mt-5 rounded-xl border border-line bg-page p-5 text-center text-xs text-muted">
            Không tìm thấy tài khoản phù hợp với bộ lọc hiện tại.
          </p>
        ) : (
          <>
            <div className="mt-4 grid gap-3 sm:hidden">
              {filteredUsers.map((item) => (
                <article key={item.id} className="rounded-xl border border-line bg-page p-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <AccountIdentity item={item} />
                    <span className="shrink-0 rounded-full border border-brand-soft-line bg-brand-soft px-2 py-0.5 text-[10px] font-semibold text-brand-ink">
                      {item.roleLabel}
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] text-muted">
                    Phiên đang hoạt động: <strong className="text-ink">{item.activeSessionCount}</strong>
                  </p>
                  <div className="mt-3">
                    <AccountRowActions item={item} busyUserId={busyUserId} onChangeRole={onChangeRole} onRevokeSessions={onRevokeSessions} />
                  </div>
                </article>
              ))}
            </div>

            <div className="mt-4 hidden sm:block">
              <table className="w-full table-fixed border-collapse text-left">
                <thead>
                  <tr className="border-b border-line bg-page text-[11px] text-muted">
                    <th className="w-[38%] px-3 py-2.5 font-semibold">Tài khoản</th>
                    <th className="w-[18%] px-3 py-2.5 font-semibold">Vai trò</th>
                    <th className="w-[12%] px-3 py-2.5 font-semibold">Phiên</th>
                    <th className="w-[32%] px-3 py-2.5 font-semibold">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((item) => (
                    <tr key={item.id} className="border-b border-line last:border-b-0">
                      <td className="px-3 py-3 align-top"><AccountIdentity item={item} /></td>
                      <td className="px-3 py-3 align-top">
                        <span className="inline-block rounded-full border border-brand-soft-line bg-brand-soft px-2.5 py-0.5 text-[11px] font-semibold text-brand-ink">
                          {item.roleLabel}
                        </span>
                      </td>
                      <td className="px-3 py-3 align-top text-xs font-semibold text-ink">{item.activeSessionCount}</td>
                      <td className="px-3 py-3 align-top">
                        <AccountRowActions item={item} busyUserId={busyUserId} onChangeRole={onChangeRole} onRevokeSessions={onRevokeSessions} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <CreateAccountForm isCreating={isCreating} onCreateUser={onCreateUser} />
    </div>
  );
}
