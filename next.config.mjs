/** @type {import('next').NextConfig} */
const nextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Đóng gói chắc chắn tệp mẫu Word cho 2 route đọc nó lúc chạy (đúng 1 tệp, không lấy cả thư mục)
  outputFileTracingIncludes: {
    "/api/mau-word": ["./assets/templates/viet-y-benh-an-mau.docx"],
    "/api/xuat-word": ["./assets/templates/viet-y-benh-an-mau.docx"],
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
