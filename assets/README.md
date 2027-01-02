# Tài nguyên Hình ảnh & Media Nội bộ (`assets/`)

Thư mục này chứa mẫu biểu trống chính thức, ảnh chụp màn hình minh họa, logo, sơ đồ tĩnh hoặc video hướng dẫn nội bộ dùng lâu dài theo `.claude/rules/docs/asset-placement.md`.

- `templates/viet-y-badt-chuan.docx` — Form **"BỆNH ÁN NGOẠI TRÚ – Y HỌC CỔ TRUYỀN"** của phòng khám (nhận 2/1/2027), chỉ là khung trống, không có dữ liệu bệnh nhân. Là mẫu duy nhất của web: tờ bệnh án trên màn hình (`/api/mau-word`) và file Word tải về (`/api/xuat-word`) đều dựng từ tệp này. Mẫu 9 trang trước đó đã gỡ ở T132d, xem lại trong lịch sử git.

- Các tệp `.html` sơ đồ / prototype cho người xem đặt tại `docs/<nhóm>/` (ví dụ `docs/06-design/`).
- Các tệp `.json`, `.csv`, `.xml` dữ liệu mẫu rời đặt tại `data/<nguồn>/`.
- Icon tĩnh mà ứng dụng Next.js nhúng công khai qua URL gốc `/<ten-file>` đặt tại `public/`.
- **Cấm tuyệt đối:** Không lưu file âm thanh khám bệnh, ảnh chữ viết tay hay PDF xét nghiệm vào đây.
