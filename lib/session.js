import { auth } from "./auth.js";

// Đọc phiên đăng nhập hiện tại từ headers của request
export async function getSessionUser(headers) {
  const session = await auth.api.getSession({ headers });
  return session?.user ?? null;
}
