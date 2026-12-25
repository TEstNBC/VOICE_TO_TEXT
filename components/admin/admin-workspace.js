"use client";

// Điều phối toàn bộ trạng thái khu quản trị (/admin): chuyển tab, tải lại dữ liệu, gọi API POST/PATCH và hiện Toast.

import { useEffect, useRef, useState } from "react";
import Toast from "@/components/ui/toast";
import AdminShell from "./admin-shell";
import AccountsPanel from "./accounts-panel";
import PermissionsMatrixPanel from "./permissions-matrix-panel";
import AccessLogPanel from "./access-log-panel";
import AgentMonitorPanel from "./agent-monitor-panel";

const EMPTY_STATS = { totalUsers: 0, doctorCount: 0, adminCount: 0, activeSessionCount: 0 };

export default function AdminWorkspace({ currentUser, initialOverview, initialError = "" }) {
  const [activeTab, setActiveTab] = useState("accounts");
  const [overview, setOverview] = useState(initialOverview);
  const [loadError, setLoadError] = useState(initialError);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [busyUserId, setBusyUserId] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const toastTimerRef = useRef(null);

  // Hủy hẹn giờ Toast khi rời trang để tránh rò rỉ bộ nhớ
  useEffect(() => () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
  }, []);

  // Hiển thị thông báo nhanh trong 3,2 giây
  function showToast(message) {
    setToastMessage(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(""), 3200);
  }

  // Tải lại tổng quan khu quản trị từ GET /api/admin/overview
  async function refreshOverview({ silent = false } = {}) {
    setIsRefreshing(true);
    try {
      const response = await fetch("/api/admin/overview", { method: "GET", cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = data?.error || "Không thể tải lại dữ liệu khu quản trị.";
        setLoadError(message);
        if (!silent) showToast(message);
        return false;
      }
      setOverview(data);
      setLoadError("");
      if (!silent) showToast("Đã làm mới dữ liệu khu quản trị.");
      return true;
    } catch {
      const message = "Không thể kết nối máy chủ để làm mới dữ liệu.";
      setLoadError(message);
      if (!silent) showToast(message);
      return false;
    } finally {
      setIsRefreshing(false);
    }
  }

  // Gửi yêu cầu cấp tài khoản nội bộ mới qua POST /api/admin/users
  async function handleCreateUser(payload) {
    setIsCreating(true);
    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        return { ok: false, error: data?.error || "Không thể tạo tài khoản mới." };
      }
      await refreshOverview({ silent: true });
      showToast(data?.message || "Đã tạo tài khoản nội bộ thành công.");
      return { ok: true };
    } catch {
      return { ok: false, error: "Không thể kết nối máy chủ." };
    } finally {
      setIsCreating(false);
    }
  }

  // Gửi yêu cầu đổi vai trò hoặc thu hồi phiên cho tài khoản khác qua PATCH /api/admin/users
  async function handlePatchUser(targetUser, bodyPayload, fallbackError) {
    setBusyUserId(targetUser.id);
    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyPayload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        showToast(data?.error || fallbackError);
        return;
      }
      await refreshOverview({ silent: true });
      showToast(data?.message || "Đã cập nhật tài khoản.");
    } catch {
      showToast("Không thể kết nối máy chủ.");
    } finally {
      setBusyUserId("");
    }
  }

  return (
    <>
      <AdminShell
        currentUser={currentUser}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        stats={overview?.stats ?? EMPTY_STATS}
        isRefreshing={isRefreshing}
        onRefresh={() => refreshOverview({ silent: false })}
      >
        {loadError ? (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-alert-line bg-alert-soft px-4 py-3 text-xs text-alert-ink"
          >
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => refreshOverview({ silent: false })}
              className="min-h-10 rounded-lg border border-alert-line bg-paper px-2.5 py-1 font-semibold text-alert-ink"
            >
              Thử lại
            </button>
          </div>
        ) : null}

        {activeTab === "accounts" ? (
          <AccountsPanel
            users={overview?.users ?? []}
            busyUserId={busyUserId}
            isCreating={isCreating}
            onCreateUser={handleCreateUser}
            onChangeRole={(targetUser, nextRole) =>
              handlePatchUser(
                targetUser,
                { targetUserId: targetUser.id, action: "set_role", role: nextRole },
                "Không thể cập nhật vai trò."
              )
            }
            onRevokeSessions={(targetUser) =>
              handlePatchUser(
                targetUser,
                { targetUserId: targetUser.id, action: "revoke_sessions" },
                "Không thể thu hồi phiên đăng nhập."
              )
            }
          />
        ) : null}

        {activeTab === "permissions" ? (
          <PermissionsMatrixPanel matrix={overview?.permissionMatrix ?? []} />
        ) : null}

        {activeTab === "logs" ? <AccessLogPanel logs={overview?.accessLogs ?? []} /> : null}

        {activeTab === "agents" ? <AgentMonitorPanel /> : null}
      </AdminShell>

      <Toast message={toastMessage} />
    </>
  );
}
