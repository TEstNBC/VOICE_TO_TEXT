# T64: viết sổ tay triển khai VPS và sao lưu/khôi phục (chỉ tài liệu)

## Vì sao
`docs/04-van-hanh/README.md` hứa có hướng dẫn triển khai VPS Việt Nam, Docker/HTTPS, sao lưu và khôi phục PostgreSQL, nhưng thư mục chỉ có `huong-dan-khoi-tao.md`. Giai đoạn 1 kết thúc 14/1/2027 nên cần sổ tay trước khi lên máy chủ thật.

## Cần làm
Tạo đúng 2 tệp, mỗi tệp **dưới 200 dòng**, tiếng Việt, giữ thuật ngữ tiếng Anh:
1. `docs/04-van-hanh/trien-khai-vps.md`: điều kiện máy chủ; các bước triển khai (`npm ci`, `npm run build`, `npm start`, `npm run db:push`, `npm run db:seed` chỉ cho môi trường thử); bảng biến môi trường (CHỈ TÊN và ý nghĩa, lấy từ `.env.example`, KHÔNG ghi giá trị thật); PostgreSQL chỉ lắng nghe `127.0.0.1` (xem `docker-compose.yml`); đặt Next.js sau reverse proxy HTTPS (ví dụ nginx, ghi rõ là gợi ý); lý do bắt buộc HTTPS (trình duyệt chỉ cho mở micro trên HTTPS, xem `lib/soniox/`); tiến trình chạy nền (ví dụ systemd); kiểm tra sau triển khai (đăng nhập, `/api/soniox-key` cần đăng nhập, bác sĩ vào `/admin` bị chặn); quay lui khi lỗi.
2. `docs/04-van-hanh/sao-luu-va-khoi-phuc.md`: cái gì cần sao lưu (PostgreSQL: tài khoản, phân quyền, nhật ký quản trị, bảng `handwriting_note`; `.env` lưu riêng, KHÔNG sao lưu chung với dữ liệu); lệnh `pg_dump`/`pg_restore` mẫu; tần suất; nơi lưu; quy trình thử khôi phục định kỳ; ghi rõ ràng buộc trong `AGENTS.md`: **trước khi dùng dữ liệu thật phải có thời hạn tự xóa, tính cả bản sao lưu, và được người phụ trách pháp lý duyệt**.

Cập nhật: `docs/04-van-hanh/README.md` (liệt kê 2 tệp mới), `docs/README.md` (thêm 1 dòng mô tả cho mỗi tệp mới và 1 dòng cho brief này nếu chưa có).

## Nguyên tắc nội dung
- Đọc để lấy sự thật từ: `docker-compose.yml`, `.env.example` (KHÔNG đọc `.env`), `package.json`, `next.config.mjs`, `drizzle.config.js`, `lib/db/schema.js`, `proxy.js`, `docs/02-ky-thuat/bao-mat-va-rui-ro.md`, `AGENTS.md`, `docs/04-van-hanh/huong-dan-khoi-tao.md`.
- Chỗ nào repo chưa quyết (tên nhà cung cấp VPS, tên miền, số ngày lưu bản sao lưu, nơi lưu bản sao lưu ngoài máy) thì ghi mục **"Cần quyết"** kèm câu hỏi, KHÔNG tự bịa số liệu hay tên dịch vụ.
- Không ghi khóa API, mật khẩu, tên miền thật, IP thật; chỉ dữ liệu giả hoặc chỗ giữ chỗ như `<ten-mien>`.
- Lệnh viết cho người mới: mỗi lệnh có một dòng giải thích.

## Cấm
Không sửa code, không sửa `package.json`, không đọc `.env*`, không thêm thư viện, không commit, push, tạo PR. Chỉ tạo/sửa các tệp nêu trên.

## Nghiệm thu
`npm run lint`, `npm test` (test về docs/README và tệp dưới 200 dòng phải đạt; riêng `project-layout-rules` lỗi `.git` trong worktree là bình thường), `npm run build` đạt. Claude sẽ soát nội dung.
