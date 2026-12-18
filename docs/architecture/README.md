# Kiến trúc Hệ thống, Bảo mật & Pháp lý (`docs/architecture/`)

Thư mục này chứa tài liệu mô tả luồng hoạt động kỹ thuật, quyết định kiến trúc, chốt chặn bảo mật dữ liệu y tế và tuân thủ pháp lý Việt Nam.

## Danh sách tệp hiện có

- `quy-trinh.md` — Tóm tắt luồng dữ liệu đầu–cuối từ micro/camera trên trình duyệt bác sĩ qua Soniox WebSocket, các API route trên VPS Việt Nam, bước gộp hồ sơ có gắn nguồn tới bước bác sĩ duyệt ký và xuất tệp Word.
- `bao-mat-va-rui-ro.md` — Tổng hợp quyết định công nghệ đã chốt, lưu ý kỹ thuật/vận hành VPS, yêu cầu tuân thủ Luật Bảo vệ dữ liệu cá nhân `91/2025/QH15` & Nghị định `356/2025/NĐ-CP`, dự trù chi phí và bảng quản trị rủi ro.

## Khi nào thêm tệp vào thư mục này?

Khi yêu cầu AI viết **sơ đồ kiến trúc**, **thiết kế cơ sở dữ liệu / chính sách tự xóa (retention)**, **đánh giá bảo mật** hoặc **hồ sơ pháp lý trước Giai đoạn 2**, tệp `.md` đó phải được đặt tại `docs/architecture/`.
