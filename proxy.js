// Lớp proxy của Next.js 16 chặn sớm các trang giao diện khi chưa có cookie phiên Better Auth.
// Đây chỉ là lớp chặn đầu tiên; mọi kiểm tra phiên thật và phân quyền vẫn thực hiện đầy đủ ở server.

import { NextResponse } from "next/server.js";
import { getSessionCookie } from "better-auth/cookies";
import { buildLoginPath } from "./lib/auth/safe-next-path.js";

// Bảo vệ các trang giao diện: chưa có cookie phiên thì chuyển về /login
export function proxy(request) {
  const { pathname, search } = request.nextUrl;

  // Không chuyển hướng tài nguyên hệ thống Next.js, metadata OAuth (/.well-known), route API (để API tự trả 401/403 JSON) và trang đăng nhập
  if (
    pathname === "/_next" ||
    pathname.startsWith("/_next/") ||
    pathname === "/.well-known" ||
    pathname.startsWith("/.well-known/") ||
    pathname === "/favicon.ico" ||
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname === "/login" ||
    pathname.startsWith("/login/")
  ) {
    return NextResponse.next();
  }

  const sessionCookie = getSessionCookie(request);
  if (!sessionCookie) {
    // Luồng OAuth (/oauth/...) giữ nguyên hành vi cũ: /login trơn, không gắn next
    const isOAuthPath = pathname === "/oauth" || pathname.startsWith("/oauth/");
    // Giữ đường dẫn đang mở (đã lọc chống open redirect) để quay lại sau khi đăng nhập
    return NextResponse.redirect(new URL(isOAuthPath ? "/login" : buildLoginPath(`${pathname}${search}`), request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!api(?:/|$)|_next(?:/|$)|\\.well-known(?:/|$)|favicon\\.ico|login(?:/|$)|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|mjs|map|woff2|woff|ttf)$).*)",
  ],
};
