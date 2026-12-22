# Migration Cơ sở dữ liệu (`drizzle/`)

Thư mục này là đích xuất mặc định (`out: "./drizzle"` trong `drizzle.config.js`) cho các tệp SQL migration và snapshot khi chạy `drizzle-kit generate`.

- Định nghĩa bảng nguồn (schema) nằm tại `lib/db/schema.js`.
- Trong Giai đoạn 1, môi trường phát triển cục bộ có thể đồng bộ nhanh bằng `npm run db:push` (chỉ gồm các bảng xác thực Better Auth, `admin_audit_log`, `agent_run` và `agent_step` chỉ lưu metadata vận hành, cùng ngoại lệ bảng `handwriting_note` theo `AGENTS.md`).
- Khi tạo tệp migration `.sql` cho các giai đoạn sau, toàn bộ tệp migration phải nằm gọn trong thư mục `drizzle/` này.
