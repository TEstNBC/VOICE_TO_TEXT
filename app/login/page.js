"use client";

// Trang đăng nhập (/login): gửi email và mật khẩu tới Better Auth, thành công thì chuyển về trang chủ.
// Không nhận props; giữ nguyên quy trình đăng nhập qua cookie phiên ở server.

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Gửi thông tin đăng nhập tới Better Auth và hiển thị lỗi thân thiện nếu thất bại
  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage("Vui lòng nhập đầy đủ email và mật khẩu.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/sign-in/email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: trimmedEmail,
          password,
        }),
      });

      if (!response.ok) {
        if (response.status === 401 || response.status === 400) {
          setErrorMessage("Email hoặc mật khẩu chưa đúng.");
        } else {
          setErrorMessage("Đăng nhập không thành công. Vui lòng thử lại.");
        }
        return;
      }

      // Chuyển về trang chính và làm mới dữ liệu phiên từ server
      router.push("/");
      router.refresh();
    } catch {
      setErrorMessage("Không thể kết nối máy chủ. Vui lòng thử lại.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center bg-page px-4 py-8">
      <div className="w-full max-w-sm min-w-0">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold text-ink">Trợ lý bác sĩ</h1>
          <p className="mt-1 text-sm text-muted">
            Đăng nhập bằng tài khoản được cấp để tiếp tục.
          </p>
        </div>

        <section className="rounded-2xl border border-line bg-paper p-5 shadow-xs">
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-ink"
              >
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="bacsi1@demo.local"
                className="mt-1.5 block w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-ink"
              >
                Mật khẩu
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Nhập mật khẩu"
                className="mt-1.5 block w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none"
              />
            </div>

            {errorMessage ? (
              <p
                role="alert"
                className="rounded-xl border border-alert-line bg-alert-soft px-3.5 py-2.5 text-sm text-alert-ink"
              >
                {errorMessage}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-xl bg-brand py-3 text-sm font-semibold text-paper transition-opacity disabled:opacity-60"
            >
              {isSubmitting ? "Đang đăng nhập..." : "Đăng nhập"}
            </button>
          </form>
        </section>

        <p className="mt-4 text-center text-xs text-muted">
          Giai đoạn 1 chỉ sử dụng dữ liệu mẫu, không lưu hồ sơ bệnh nhân thật.
        </p>
      </div>
    </main>
  );
}
