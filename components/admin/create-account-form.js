"use client";

// Biểu mẫu cấp tài khoản nội bộ mới cho khu quản trị (/admin), có nút Hiện/Ẩn mật khẩu tránh lỗi gõ Telex.

import { useState } from "react";

const INPUT_CLASS =
  "w-full rounded-xl border border-line bg-paper px-3 py-2 text-xs text-ink outline-none focus:border-brand";

export default function CreateAccountForm({ isCreating, onCreateUser }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("doctor");
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState("");

  // Gửi biểu mẫu tạo tài khoản mới và xóa trống trường nhập khi thành công
  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    const result = await onCreateUser({ name, email, password, role });
    if (!result?.ok) {
      setFormError(result?.error || "Không thể tạo tài khoản.");
      return;
    }
    setName("");
    setEmail("");
    setPassword("");
    setRole("doctor");
    setShowPassword(false);
  }

  return (
    <section className="min-w-0 rounded-2xl border border-line bg-paper p-4 sm:p-5">
      <h2 className="text-base font-bold text-ink">Cấp tài khoản nội bộ</h2>
      <p className="mt-0.5 text-xs text-muted">
        Đăng ký công khai đã tắt; chỉ Quản trị viên được tạo tài khoản mới.
      </p>

      <form onSubmit={handleSubmit} className="mt-4 grid gap-3">
        <div className="grid gap-1">
          <label htmlFor="admin-new-name" className="text-xs font-medium text-ink">
            Họ và tên
          </label>
          <input
            id="admin-new-name"
            type="text"
            required
            minLength={2}
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="VD: BS. Nguyễn Văn An"
            className={INPUT_CLASS}
          />
        </div>

        <div className="grid gap-1">
          <label htmlFor="admin-new-email" className="text-xs font-medium text-ink">
            Email nội bộ
          </label>
          <input
            id="admin-new-email"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="bacsi3@demo.local"
            className={INPUT_CLASS}
          />
        </div>

        <div className="grid gap-1">
          <label htmlFor="admin-new-password" className="text-xs font-medium text-ink">
            Mật khẩu khởi tạo (tối thiểu 8 ký tự)
          </label>
          <div className="flex gap-1.5">
            <input
              id="admin-new-password"
              type={showPassword ? "text" : "password"}
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Nhập mật khẩu khởi tạo"
              className="min-w-0 flex-1 rounded-xl border border-line bg-paper px-3 py-2 text-xs text-ink outline-none focus:border-brand"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="min-h-10 shrink-0 rounded-xl border border-line bg-page px-3 py-2 text-xs font-medium text-ink"
            >
              {showPassword ? "Ẩn" : "Hiện"}
            </button>
          </div>
        </div>

        <div className="grid gap-1">
          <label htmlFor="admin-new-role" className="text-xs font-medium text-ink">
            Vai trò
          </label>
          <select
            id="admin-new-role"
            value={role}
            onChange={(event) => setRole(event.target.value)}
            className={INPUT_CLASS}
          >
            <option value="doctor">Bác sĩ</option>
            <option value="admin">Quản trị viên</option>
          </select>
        </div>

        {formError ? (
          <p
            role="alert"
            className="rounded-xl border border-alert-line bg-alert-soft px-3 py-2 text-xs text-alert-ink"
          >
            {formError}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={isCreating}
          className="min-h-10 mt-1 rounded-xl bg-brand px-4 py-2.5 text-xs font-semibold text-paper transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {isCreating ? "Đang tạo tài khoản..." : "＋ Cấp tài khoản nội bộ"}
        </button>
      </form>

      <div className="mt-4 rounded-xl border border-alert-line bg-alert-soft p-3 text-xs leading-relaxed text-ink">
        <p className="font-semibold text-alert-ink">Lưu ý phân tách quyền GĐ1</p>
        <p className="mt-1">
          Mật khẩu được băm trực tiếp qua Better Auth và không bao giờ lưu nhật ký. Bác sĩ chỉ xem
          đúng ca được phân công; Quản trị viên không xem hồ sơ khám bệnh.
        </p>
      </div>
    </section>
  );
}
