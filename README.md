# Trợ lý bác sĩ

Ứng dụng giúp bác sĩ ghi âm, đọc chữ viết tay, đọc phiếu xét nghiệm và gộp thông tin thành bản nháp hồ sơ khám. **Chỉ dùng dữ liệu giả** trong giai đoạn 1.

## Công nghệ
Next.js (App Router) · React · JavaScript · Tailwind CSS v4 · PostgreSQL + Drizzle ORM · Better Auth · Soniox stt-rt-v6

## Chạy thử
```bash
npm install
cp .env.example .env   # điền BETTER_AUTH_SECRET và DEMO_PASSWORD (>= 8 ký tự)
docker compose up -d   # khởi chạy PostgreSQL cục bộ
npm run db:push        # tạo 4 bảng xác thực Better Auth
npm run db:seed        # tạo 3 tài khoản demo
npm run dev            # http://localhost:3000
```

> **Lưu ý:** khi đang xem trang bằng `npm run dev` thì đừng chạy `npm run build` trên cùng thư mục rồi mở lại trang cũ bằng server đã chạy từ trước (ví dụ `npm start`). `build` xóa và tạo lại thư mục `.next` với tên file CSS mới, còn server cũ vẫn nhớ tên file CSS cũ đã bị xóa nên trang mất sạch giao diện. Cách sửa: tắt server bằng `Ctrl + C`, chạy lại `npm run dev`, rồi bấm `Ctrl + Shift + R` trên trình duyệt.

## Tài khoản demo
Mật khẩu dùng chung lấy từ biến `DEMO_PASSWORD` trong file `.env`:
- `admin@demo.local` – Quản trị (chỉ quản trị tài khoản, không xem ca khám)
- `bacsi1@demo.local` – Bác sĩ Demo 1
- `bacsi2@demo.local` – Bác sĩ Demo 2

## Lệnh kiểm tra
```bash
npm run lint
npm test
npm run build
```

## Cấu trúc
- `app/` – giao diện và API route
- `docs/` – chia việc, quy trình, bảo mật, nhật ký

## Bảo mật
- Key API chỉ nằm ở server (`.env`), không đưa lên trình duyệt.
- Không lưu âm thanh, không log nội dung khám.
- Bác sĩ chỉ xem ca của mình.

## Trạng thái
Đang làm giai đoạn 1 (15/12/2026 – 14/1/2027). Xem `docs/chia-viec.md`.
