// Lọc đường dẫn quay lại sau đăng nhập (?next=...) để chống open redirect.
// Chỉ nhận đường dẫn tương đối cùng origin; mọi giá trị đáng ngờ trả về "/".

const FALLBACK = "/";
const MAX_LENGTH = 300;
const FAKE_ORIGIN = "http://x.invalid";
// Chỉ cho ký tự ASCII in được, không khoảng trắng; cấm "\" và "%" (tránh mã hóa lách //, \, CR/LF)
const SAFE_CHARS = /^[\x21-\x7e]+$/;
const BLOCKED_PREFIXES = ["/login", "/api", "/_next"];

function isBlockedPath(pathname) {
  const lower = pathname.toLowerCase();
  return BLOCKED_PREFIXES.some((p) => lower === p || lower.startsWith(`${p}/`));
}

// Trả về pathname+search an toàn (không có hash), hoặc "/" nếu không hợp lệ
export function sanitizeNextPath(raw) {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_LENGTH) {
    return FALLBACK;
  }
  if (!SAFE_CHARS.test(raw) || raw.includes("\\") || raw.includes("%")) {
    return FALLBACK;
  }
  if (!raw.startsWith("/") || raw.startsWith("//")) {
    return FALLBACK;
  }
  let url;
  try {
    url = new URL(raw, FAKE_ORIGIN);
  } catch {
    return FALLBACK;
  }
  if (url.origin !== FAKE_ORIGIN) {
    return FALLBACK;
  }
  // Sau chuẩn hóa dấu chấm ("/..//evil.com" thành "//evil.com") vẫn phải là đường dẫn một "/"
  const { pathname, search } = url;
  if (!pathname.startsWith("/") || pathname.startsWith("//") || isBlockedPath(pathname)) {
    return FALLBACK;
  }
  const result = `${pathname}${search}`;
  return result.length > MAX_LENGTH ? FALLBACK : result;
}

// Dựng đường dẫn "/login" kèm next; next là "/" thì giữ /login trơn
export function buildLoginPath(rawNext) {
  const next = sanitizeNextPath(rawNext);
  return next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`;
}
