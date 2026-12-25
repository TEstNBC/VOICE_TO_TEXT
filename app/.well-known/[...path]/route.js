import { auth } from "@/lib/auth";

// Chuyển tiếp yêu cầu metadata OAuth (/.well-known/*) tới handler gốc của Better Auth
export async function GET(request) {
  return auth.handler(request);
}

export async function HEAD(request) {
  return auth.handler(request);
}
