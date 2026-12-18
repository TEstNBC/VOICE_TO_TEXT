# Tài liệu Thiết kế & Giao diện (`docs/design/`)

Thư mục này chứa mọi tài liệu Markdown liên quan đến thiết kế giao diện (UI/UX), hệ thống màu sắc, font chữ và quy chuẩn hiển thị trên thiết bị di động.

## Quy chuẩn thiết kế cốt lõi đang áp dụng

- **Tailwind CSS v4:** Toàn bộ biến màu, bo góc và đổ bóng được khai báo tập trung bằng `@theme` tại `app/globals.css` (tuyệt đối không dùng `tailwind.config.js`).
- **Font chữ:** `Be Vietnam Pro` nạp qua `next/font/google` tại `app/layout.js` với `subsets: ["vietnamese", "latin"]`.
- **Responsive bắt buộc:** Mọi màn hình (Đăng nhập, Bàn làm việc bác sĩ, Khu quản trị `/admin`) phải hiển thị gọn, không tràn ngang ở độ rộng màn hình **`360px`**.
- **Ẩn danh y tế trên UI:** Chỉ hiển thị mã ca (`CA-001`...), tuổi và giới tính; không có ô hay nhãn hiển thị tên thật hoặc SĐT bệnh nhân.

## Liên kết tới Prototype HTML gốc

Các tệp HTML prototype tĩnh (không phải `.md`) được quản lý theo luật Asset Management tại:
- `assets/prototypes/ban-bac-si.html` — Bản mẫu chuẩn giao diện bàn làm việc bác sĩ.
- `assets/prototypes/phong-kham-demo.html` — Bản mẫu chuẩn giao diện khu quản trị (`/admin`).

## Khi nào thêm tệp vào thư mục này?

Khi yêu cầu AI xuất tài liệu **style guide**, **bảng token màu**, **luồng trải nghiệm người dùng** hoặc **đặc tả giao diện màn hình mới**, tệp `.md` đó phải được đặt tại `docs/design/`.
