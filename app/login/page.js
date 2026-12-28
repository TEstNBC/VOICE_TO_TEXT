"use client";

// Trang đăng nhập (/login): gửi email và mật khẩu tới Better Auth, thành công thì chuyển về trang chủ.
// Không nhận props; giữ nguyên quy trình đăng nhập qua cookie phiên ở server.

import { useState } from "react";
import {
  extractOAuthQuery,
  isExpiredOAuthLink,
  pageAllowsLocalHttp,
  resolvePostLoginUrl,
} from "@/lib/oauth/login-redirect";
import { sanitizeNextPath } from "@/lib/auth/safe-next-path";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // Cho bác sĩ xem lại mật khẩu để tránh gõ nhầm dấu tiếng Việt (Telex)
  const [showPassword, setShowPassword] = useState(false);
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
    let isLoggedIn = false;
    let redirectUrl = "/";
    // Khi đi từ luồng OAuth (có sig= trong query), gửi kèm oauth_query để máy chủ điều hướng tiếp
    const oauthQuery = extractOAuthQuery(window.location.search);
    const requestBody = oauthQuery
      ? { email: trimmedEmail, password, oauth_query: oauthQuery }
      : { email: trimmedEmail, password };

    try {
      const response = await fetch("/api/auth/sign-in/email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      });

      if (response.ok) {
        isLoggedIn = true;
        if (!oauthQuery) {
          // Quay về đường dẫn đang mở trước khi bị chuyển sang /login (đã lọc chống open redirect)
          const rawNext = new URLSearchParams(window.location.search).get("next");
          redirectUrl = sanitizeNextPath(rawNext);
        } else {
          const data = await response.json().catch(() => null);
          redirectUrl = resolvePostLoginUrl(data, true, {
            allowLocalHttp: pageAllowsLocalHttp(window.location.hostname),
          });
        }
      } else if (oauthQuery && isExpiredOAuthLink(response.status, await response.clone().json().catch(() => null))) {
        // Không báo nhầm "sai mật khẩu" khi chỉ là liên kết cấp quyền quá 10 phút
        setErrorMessage("Liên kết đã hết hạn, hãy bấm Connect lại trong Claude.");
      } else if (response.status === 401 || response.status === 400) {
        setErrorMessage("Email hoặc mật khẩu chưa đúng.");
      } else {
        setErrorMessage("Đăng nhập không thành công. Vui lòng thử lại.");
      }
    } catch {
      setErrorMessage("Không thể kết nối máy chủ. Vui lòng thử lại.");
    }

    if (isLoggedIn) {
      // Tải lại toàn bộ trang (không dùng router.push) để ô mật khẩu của trang đăng nhập
      // không còn nằm ẩn trong bộ nhớ trình duyệt sau khi vào trang chính.
      // Dùng replace để nút Back không quay lại trang đăng nhập còn mật khẩu. Giữ isSubmitting = true cho tới khi chuyển trang.
      window.location.replace(redirectUrl);
      return;
    }
    // Đăng nhập chưa thành công: ẩn lại mật khẩu để không lộ trên màn hình khi báo lỗi
    setShowPassword(false);
    setIsSubmitting(false);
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
              <div className="relative mt-1.5">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Nhập mật khẩu"
                  className="block w-full rounded-xl border border-line bg-paper py-2.5 pl-3.5 pr-16 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  className="absolute inset-y-0 right-0 rounded-r-xl px-4 text-xs font-medium text-brand-ink hover:text-brand"
                >
                  {showPassword ? "Ẩn" : "Hiện"}
                </button>
              </div>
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
              className="w-full rounded-xl bg-brand py-3 text-sm font-semibold text-paper transition-colors hover:bg-brand-ink disabled:opacity-60"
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
