"use client";

// Nút đăng xuất phiên Better Auth hiện tại và điều hướng về trang /login.
// Không nhận props; dùng chung ở đầu trang bác sĩ và trang tài khoản quản trị.

import { useState } from "react";

export default function LogoutButton() {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // Gọi API đăng xuất của Better Auth, chỉ rời trang khi server xác nhận thành công
  async function handleLogout() {
    setIsLoading(true);
    setErrorMessage("");
    try {
      const response = await fetch("/api/auth/sign-out", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });

      if (!response.ok) {
        setErrorMessage("Đăng xuất thất bại, vui lòng thử lại.");
        setIsLoading(false);
        return;
      }

      // Tải lại toàn bộ trang (không dùng router.push) để xóa bản nháp ca khám và dữ liệu admin
      // mà Next.js còn giữ ẩn trong bộ nhớ trình duyệt; máy dùng chung không để lộ cho người sau.
      // Dùng replace để nút Back không quay lại trang ca khám cũ. Giữ isLoading = true cho tới khi chuyển trang.
      window.location.replace("/login");
    } catch {
      setErrorMessage("Không thể kết nối máy chủ.");
      setIsLoading(false);
    }
  }

  return (
    <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2">
      {errorMessage ? (
        <span role="alert" className="text-sm text-alert-ink">
          {errorMessage}
        </span>
      ) : null}
      <button
        type="button"
        onClick={handleLogout}
        disabled={isLoading}
        className="shrink-0 rounded-xl border border-line bg-paper px-3 py-2 text-sm font-semibold text-ink transition-opacity disabled:opacity-60"
      >
        {isLoading ? "Đang thoát..." : "Đăng xuất"}
      </button>
    </div>
  );
}
