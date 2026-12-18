# Vùng Lưu trữ Tạm Cục bộ (`tmp/`)

Thư mục này dùng để cất giữ gọn gàng các tệp tạm trên máy cá nhân mà **không đẩy lên Git** (`.gitignore` đã bỏ qua toàn bộ `tmp/*`, chỉ giữ lại tệp `tmp/README.md` này):

- `tmp/archive/` — Các gói nén `.zip`, tệp Word ghi chú cá nhân (`.docx`) và bản sao lưu cấu hình khởi tạo ban đầu.
- `tmp/reports/` — Các thư mục kết quả phân tích sinh tự động dung lượng lớn hoặc kèm bộ nhớ đệm (như `graphify-out/`).

> **Chốt chặn bảo mật:** Ngay cả trong `tmp/` cục bộ cũng tuyệt đối không lưu khóa API, tệp `.env`, âm thanh ghi âm khám bệnh, ảnh/PDF xét nghiệm hay dữ liệu bệnh nhân thật.
