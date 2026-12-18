# Thư viện Tài liệu Dự án (`docs/`)

Mọi tài liệu Markdown của dự án **Trợ lý bác sĩ** được gom tại đây theo quy tắc `.agents/rules/doc-layout.md`. Mở bất kỳ thư mục con nào và đọc `README.md` đầu tiên để tìm đúng tệp trong dưới **10 giây**.

## Sơ đồ bố cục tài liệu

```mermaid
flowchart LR
  DOCS["docs/"] --> CORE["Sổ trực chiến<br/>ke-hoach.md & nhat-ky.md"]
  DOCS --> DESIGN["design/<br/>Giao diện & Style"]
  DOCS --> PRODUCT["product/<br/>Lộ trình & Chia việc"]
  DOCS --> ARCH["architecture/<br/>Kiến trúc & Bảo mật"]
  DOCS --> GUIDES["guides/<br/>Hướng dẫn & Prompt"]
  DOCS --> BRIEFS["giao-viec/<br/>Brief giao cho AI"]
  DOCS --> REPORTS["reports/<br/>Báo cáo phân tích"]
```

## Danh mục tra cứu nhanh

| Thư mục / Tệp | Ý nghĩa | Khi nào cần mở? |
| --- | --- | --- |
| `ke-hoach.md` | Kế hoạch & tiêu chí nghiệm thu của việc đang làm | Khi chạy vòng `/giao-viec`, `tester` hoặc `reviewer`. |
| `nhat-ky.md` | Nhật ký lịch sử hoàn thành các việc `T0..T23` | Khi cần xem lịch sử thay đổi, quyết định và kết quả test từng đợt. |
| `design/` | Tài liệu thiết kế UI/UX, token màu `@theme`, chuẩn `360px` | Khi xuất hoặc tra cứu style guide, bố cục màn hình bác sĩ / admin. |
| `product/` | Lộ trình sản phẩm (roadmap), chia giai đoạn & danh sách việc | Khi xem kế hoạch Giai đoạn 1–2 và phân vai model (`chia-viec.md`). |
| `architecture/` | Luồng dữ liệu hệ thống, bảo mật, pháp lý & quản trị rủi ro | Khi kiểm tra luồng giọng nói/OCR và quy định Luật BVDLCN (`bao-mat-va-rui-ro.md`). |
| `guides/` | Hướng dẫn khởi tạo môi trường, vận hành & mẫu prompt soát chéo | Khi cài máy mới hoặc lấy mẫu câu nhắc kiểm tra chéo cho AI. |
| `giao-viec/` | Các bản giao việc độc lập (assignment briefs) cho `agy` | Khi giao việc tự động qua `scripts/agy-giao-viec.ps1`. |
| `reports/` | Báo cáo phân tích đồ thị mã nguồn, kiểm toán & đánh giá AI | Khi xem tổng quan kết nối module (`graph-report.md`) hoặc kết quả benchmark. |

> **Mẹo tìm nhanh:** Bấm `Ctrl + P` (hoặc `Ctrl + B` để bật cây thư mục bên trái trên Windows, `Cmd + B` trên Mac), gõ tên thư mục/tệp và bấm `Enter`.
