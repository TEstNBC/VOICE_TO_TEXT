# Tài nguyên Hình ảnh & Media Nội bộ (`assets/`)

Thư mục này chứa mẫu biểu trống chính thức, ảnh chụp màn hình minh họa, logo, sơ đồ tĩnh hoặc video hướng dẫn nội bộ dùng lâu dài theo `.claude/rules/docs/asset-placement.md`.

- `templates/viet-y-benh-an-mau.docx` — Mẫu Word gốc 9 trang **"BỆNH ÁN VÀ HƯỚNG DẪN ĐIỀU TRỊ"** của Phòng khám Việt Y (chỉ chứa khung mẫu trống, Logo Việt Y, watermark chìm, QR Zalo, footer và Mục `1/..12/`; không chứa dữ liệu bệnh nhân). Dùng để `/api/xuat-word` bơm trực tiếp dữ liệu bản nháp trên RAM.
- `templates/viet-y-badt-chuan.docx` — Form **"BỆNH ÁN NGOẠI TRÚ – Y HỌC CỔ TRUYỀN"** mới của phòng khám (nhận 2/1/2027), dùng cho file Word tải về từ T131. Mẫu cũ ở trên chỉ còn dùng cho màn hình tới khi xong T132.

- Các tệp `.html` sơ đồ / prototype cho người xem đặt tại `docs/<nhóm>/` (ví dụ `docs/06-design/`).
- Các tệp `.json`, `.csv`, `.xml` dữ liệu mẫu rời đặt tại `data/<nguồn>/`.
- Icon tĩnh mà ứng dụng Next.js nhúng công khai qua URL gốc `/<ten-file>` đặt tại `public/`.
- **Cấm tuyệt đối:** Không lưu file âm thanh khám bệnh, ảnh chữ viết tay hay PDF xét nghiệm vào đây.
