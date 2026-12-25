# `04-van-hanh/` — Cài đặt, Triển khai & Sổ tay Vận hành

Ngăn này chứa hướng dẫn thiết lập môi trường, triển khai VPS Việt Nam, cấu hình Docker/HTTPS, giám sát và quy trình sao lưu/khôi phục PostgreSQL:

- `huong-dan-khoi-tao.md` — Hướng dẫn thiết lập máy phát triển ban đầu và cách chạy vòng lặp `/giao-viec`.
- `trien-khai-vps.md` — Sổ tay triển khai VPS tại Việt Nam, biến môi trường, PostgreSQL cục bộ, reverse proxy HTTPS và quay lui.
- `sao-luu-va-khoi-phuc.md` — Quy trình sao lưu/khôi phục PostgreSQL (`pg_dump`/`pg_restore`), tách riêng `.env` và ràng buộc thời hạn tự xóa.
