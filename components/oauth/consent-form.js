"use client";

// Form đồng ý cấp quyền connector Claude: bác sĩ bấm "Cho phép" / "Từ chối".
// Tài khoản không phải bác sĩ: tự gửi accept:false đúng 1 lần rồi chuyển về Claude.
// Không đọc biến môi trường, không ghi log; chỉ chuyển trang theo URL an toàn máy chủ trả về.

import { useEffect, useRef, useState } from "react";
import { SCOPE_LABELS } from "@/lib/oauth/config";
import { isSafePostLoginUrl, pageAllowsLocalHttp } from "@/lib/oauth/login-redirect";

// Gửi quyết định tới Better Auth; trả về URL an toàn để chuyển trang, hoặc "" nếu lỗi
async function sendConsent(accept, oauthQuery) {
  const response = await fetch("/api/auth/oauth2/consent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ accept, oauth_query: oauthQuery }),
  });
  if (!response.ok) return "";
  const data = await response.json().catch(() => null);
  const url = typeof data?.url === "string" ? data.url : "";
  return isSafePostLoginUrl(url, { allowLocalHttp: pageAllowsLocalHttp(window.location.hostname) }) ? url : "";
}

export default function ConsentForm({ oauthQuery, scopes, allow, clientName, clientHost, userEmail }) {
  const [status, setStatus] = useState("idle"); // idle | sending | error
  // Chống React StrictMode chạy effect 2 lần: chỉ tự gửi từ chối đúng 1 lần
  const autoDenySentRef = useRef(false);

  async function submit(accept) {
    setStatus("sending");
    try {
      const url = await sendConsent(accept, oauthQuery);
      if (url) {
        // Dùng replace để nút Back không quay lại trang đồng ý đã xử lý
        window.location.replace(url);
        return;
      }
    } catch {
      // Lỗi mạng: rơi xuống báo lỗi bên dưới
    }
    setStatus("error");
  }

  useEffect(() => {
    if (allow || autoDenySentRef.current) return;
    autoDenySentRef.current = true;
    submit(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allow]);

  const isSending = status === "sending";

  if (!allow) {
    return (
      <section className="w-full min-w-0 rounded-2xl border border-alert-line bg-paper p-5 shadow-xs">
        <h1 className="text-lg font-bold break-words text-ink">Không thể cấp quyền</h1>
        <p className="mt-2 text-sm leading-relaxed break-words text-muted">
          Tài khoản này không được kết nối Claude. Chỉ bác sĩ mới cấp quyền được.
        </p>
        <p className="mt-3 text-xs break-words text-muted">
          {status === "error"
            ? "Chưa chuyển về Claude được. Bạn có thể đóng trang này."
            : "Đang báo từ chối cho Claude..."}
        </p>
      </section>
    );
  }

  return (
    <section className="w-full min-w-0 rounded-2xl border border-line bg-paper p-5 shadow-xs">
      <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-ink">
        Connector Claude
      </span>
      <h1 className="mt-3 text-lg font-bold break-words text-ink">
        {clientName} xin quyền truy cập
      </h1>
      <p className="mt-1 text-xs break-words text-muted">
        {clientHost ? `Địa chỉ: ${clientHost} · ` : ""}tên do ứng dụng tự khai
      </p>
      {userEmail ? (
        <p className="mt-2 text-sm break-all text-muted">
          Tài khoản: <span className="font-semibold text-ink">{userEmail}</span>
        </p>
      ) : null}

      <p className="mt-4 text-sm font-semibold text-ink">Ứng dụng sẽ được phép:</p>
      {scopes.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Không xin quyền nào trong danh sách hỗ trợ.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {scopes.map((scope) => (
            <li
              key={scope}
              className="rounded-xl border border-line bg-page px-3 py-2 text-sm leading-relaxed break-words text-ink"
            >
              {SCOPE_LABELS[scope] ?? scope}
            </li>
          ))}
        </ul>
      )}

      {status === "error" ? (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-alert-line bg-alert-soft px-3 py-2 text-sm break-words text-alert-ink"
        >
          Chưa gửi được lựa chọn. Vui lòng thử lại, hoặc bấm Connect lại trong Claude.
        </p>
      ) : null}

      <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
        <button
          type="button"
          disabled={isSending}
          onClick={() => submit(true)}
          className="min-h-11 flex-1 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-paper disabled:opacity-60"
        >
          {isSending ? "Đang gửi..." : "Cho phép"}
        </button>
        <button
          type="button"
          disabled={isSending}
          onClick={() => submit(false)}
          className="min-h-11 flex-1 rounded-xl border border-line bg-page px-4 py-2 text-sm font-semibold text-ink disabled:opacity-60"
        >
          Từ chối
        </button>
      </div>
    </section>
  );
}
