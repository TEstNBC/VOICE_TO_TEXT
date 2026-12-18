# Script Tiện ích & Tự động hóa (`scripts/`)

Thư mục này chứa các script chạy từ dòng lệnh phục vụ khởi tạo dữ liệu mẫu và điều phối quy trình phát triển:

- `seed-demo.js` — Tạo/cập nhật 3 tài khoản mẫu (`admin@demo.local`, `bacsi1@demo.local`, `bacsi2@demo.local`) vào PostgreSQL từ mật khẩu `DEMO_PASSWORD` trong `.env` (chạy qua `npm run db:seed`).
- `agy-giao-viec.ps1` — Script PowerShell giao một bản brief trong `docs/giao-viec/<viec>.md` cho Antigravity CLI (`agy`) chạy trên nhánh riêng với danh sách lệnh cho phép chặt chẽ và chặn cứng đọc `.env`.

> Mọi script tiện ích mới (`.js`, `.mjs`, `.ps1`, `.sh`) phải đặt tại thư mục `scripts/` này, không đặt ở thư mục gốc.
