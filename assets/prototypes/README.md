# Bản mẫu Giao diện HTML (`assets/prototypes/`)

Thư mục này lưu các tệp HTML prototype thiết kế giao diện gốc trước khi chuyển thành các React Component của Next.js:

- `ban-bac-si.html` — Bản mẫu thiết kế bàn làm việc bác sĩ (4 nguồn thông tin, khung gộp bản nháp, thanh trạng thái duyệt và bảng màu `@theme` gốc).
- `phong-kham-demo.html` — Bản mẫu thiết kế khu quản trị `/admin` (quản lý tài khoản & phiên, ma trận phân quyền, nhật ký truy cập).

> **Lưu ý bảo mật:** Bản prototype ban đầu có chứa tên nhân vật mẫu giả định để minh họa bố cục. Trong mã nguồn ứng dụng thật (`app/`, `components/`, `lib/`), luật `AGENTS.md` cấm dùng tên bệnh nhân và chỉ dùng mã ca (`CA-001`...). Không đưa các tệp HTML này vào `public/`.
