# Kho Dữ liệu Mẫu Giả lập (`data/`)

Thư mục này chứa các tệp dữ liệu rời (`.json`, `.csv`, `.xml`) chia theo thư mục con `data/<nguồn>/` để phục vụ kiểm thử hoặc đối chiếu độ chính xác AI theo `.claude/rules/docs/asset-placement.md`.

- Dữ liệu 5 ca mẫu cố định chạy trực tiếp trong mã nguồn Giai đoạn 1 nằm tại `lib/sample-cases.js`.
- **Chốt chặn bảo mật:** Chỉ được lưu dữ liệu giả gắn với mã ca (`CA-001`...), tuyệt đối không lưu tên thật, SĐT, CCCD hay thông tin bệnh nhân thật.
