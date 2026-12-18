# Kho Tài nguyên Phi-Markdown (`assets/`)

Thư mục này lưu toàn bộ tài nguyên tĩnh nội bộ của dự án (prototype HTML, báo cáo nhẹ, ảnh minh họa tài liệu, bộ dữ liệu mẫu giả lập) theo quy tắc `.agents/rules/asset-management.md`.

> **Khác biệt quan trọng với `public/`:** Mọi tệp trong `public/` sẽ được Next.js mở công khai ra internet tại `/<ten-file>`. Vì vậy, các bản thiết kế HTML mẫu, báo cáo nội bộ hay dữ liệu thử nghiệm **bắt buộc phải đặt trong `assets/`**, tuyệt đối không bỏ vào `public/`.

## Cấu trúc thư mục con

| Thư mục | Chứa loại tệp nào? |
| --- | --- |
| `prototypes/` | Các tệp HTML giao diện mẫu tĩnh (`ban-bac-si.html`, `phong-kham-demo.html`). |
| `reports/` | Các báo cáo HTML / JSON gọn nhẹ (`< 200 KB`) cần theo dõi phiên bản trên Git. |
| `media/` | Ảnh chụp màn hình, sơ đồ kiến trúc, hình minh họa phục vụ tài liệu nội bộ. |
| `datasets/` | Các bộ dữ liệu giả lập rời (`.json`, `.csv`) phục vụ kiểm thử và đánh giá AI. |

## Nguyên tắc bảo mật bắt buộc

- **Không lưu dữ liệu khám bệnh:** Cấm lưu file ghi âm giọng nói, ảnh chụp chữ viết tay, PDF phiếu xét nghiệm hoặc tệp `.docx` xuất hồ sơ vào `assets/`.
- **Chỉ dùng mã ca giả:** Không đưa họ tên, SĐT, CCCD hay thông tin bệnh nhân thật vào bất kỳ tệp nào trong thư mục này.
