/** @type {import('next').NextConfig} */
const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
];

const nextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Không lộ thông tin máy chủ (Next.js) qua header X-Powered-By
  poweredByHeader: false,
  // Gắn header bảo mật cơ bản cho mọi phản hồi; HSTS chỉ bật khi chạy production
  async headers() {
    const headers = [...SECURITY_HEADERS];
    if (process.env.NODE_ENV === "production") {
      headers.push({
        key: "Strict-Transport-Security",
        value: "max-age=31536000; includeSubDomains",
      });
    }
    return [{ source: "/:path*", headers }];
  },
  // Đóng gói chắc chắn tệp mẫu Word cho 2 route đọc nó lúc chạy (đúng từng tệp, không lấy cả thư mục).
  // T131–T132: cả file tải về (/api/xuat-word) và màn hình xem trước (/api/mau-word) dùng form BADT mới, giữ mẫu cũ chưa gỡ.
  outputFileTracingIncludes: {
    "/api/mau-word": ["./assets/templates/viet-y-benh-an-mau.docx", "./assets/templates/viet-y-badt-chuan.docx"],
    "/api/xuat-word": ["./assets/templates/viet-y-benh-an-mau.docx", "./assets/templates/viet-y-badt-chuan.docx"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
