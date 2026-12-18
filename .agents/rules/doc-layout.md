---
description: Quy tắc bố cục tài liệu Markdown (Doc Layout) — cấm vứt tài liệu ra thư mục gốc và định tuyến mọi file .md vào đúng thư mục trong docs/.
---

# File 1 — Doc Layout (Quy tắc bố cục tài liệu `.md`)

Mọi AI (Antigravity, Claude Code, Codex, Gemini) khi tạo mới, chỉnh sửa hoặc dọn dẹp tệp Markdown (`.md`) phải tuân thủ nghiêm ngặt bản đồ này.

## 1. Khóa sạch thư mục gốc (`/`)

Ở thư mục gốc của dự án **CHỈ ĐƯỢC PHÉP** có đúng **3 tệp `.md`**:
- `README.md` — Hướng dẫn cài đặt, vận hành nhanh và tổng quan Giai đoạn 1 (`< 200` dòng).
- `AGENTS.md` — Luật chung tối cao cho mọi AI làm việc trong dự án.
- `CLAUDE.md` — Điểm nối cấu hình để Claude Code tự động nạp `@AGENTS.md`.

> **Cấm tuyệt đối:** Không tạo hay để sót bất kỳ tệp `.md` nào khác ở thư mục gốc. Mọi tài liệu khác phải đặt trong `docs/` (hoặc là `README.md` chỉ dẫn bên trong từng thư mục).

## 2. Bản đồ định tuyến tài liệu trong `docs/`

| Yêu cầu / Loại tài liệu | Thư mục đích | Ví dụ tệp |
| --- | --- | --- |
| Mục lục tổng thể toàn bộ tài liệu | `docs/README.md` | `docs/README.md` |
| Sổ trực chiến của vòng lặp `/giao-viec` | `docs/` (cố định) | `docs/ke-hoach.md`, `docs/nhat-ky.md` |
| Thiết kế giao diện, style, bảng màu `@theme`, bố cục `360px` | `docs/design/` | `style-guide.md`, `luong-man-hinh.md` |
| Sản phẩm, lộ trình (roadmap), phân chia giai đoạn & việc | `docs/product/` | `chia-viec.md`, `roadmap-gd2.md` |
| Kiến trúc hệ thống, luồng dữ liệu, bảo mật, pháp lý & rủi ro | `docs/architecture/` | `quy-trinh.md`, `bao-mat-va-rui-ro.md` |
| Hướng dẫn cài đặt, sổ tay vận hành VPS, mẫu câu nhắc (prompt) | `docs/guides/` | `huong-dan-khoi-tao.md`, `soat-cheo-antigravity.md` |
| Bản giao việc chi tiết (assignment briefs) cho AI chạy độc lập | `docs/giao-viec/` | `t14-nhat-ky-admin-vao-db.md` |
| Báo cáo phân tích mã nguồn, kiểm toán kỹ thuật, kết quả thử AI | `docs/reports/` | `graph-report.md` |

> **Lưu ý tương thích:** Giữ cố định đường dẫn `docs/ke-hoach.md`, `docs/nhat-ky.md` và `docs/giao-viec/<viec>.md` vì `.claude/skills/giao-viec/SKILL.md`, các agent `tester`/`reviewer` và `scripts/agy-giao-viec.ps1` đang đọc/ghi trực tiếp vào các đường dẫn này.

## 3. Luật tự mở rộng & bắt buộc có `README.md`

1. **Mỗi thư mục một `README.md`:** Mọi thư mục con trong `docs/` bắt buộc phải có tệp `README.md` ngắn gọn nêu rõ: thư mục này chứa gì và danh sách các tệp quan trọng bên trong, giúp người dùng tìm thấy bất kỳ tệp nào trong **10 giây**.
2. **Không khớp thì tạo thư mục mới:** Nếu tài liệu mới không khớp với nhóm nào ở mục 2, AI không được vứt ra ngoài mà phải:
   - Tạo thư mục con mới `docs/<ten-nhom-kebab-case>/`.
   - Tạo ngay `docs/<ten-nhom-kebab-case>/README.md` mô tả ý nghĩa thư mục.
   - Cập nhật thêm dòng chỉ dẫn vào `docs/README.md`.

## 4. Quy chuẩn viết & vòng lặp làm gọn (ADLC)

- **Giới hạn độ dài:** Giữ mỗi tệp `.md` gọn dưới **200 dòng** (trừ `docs/nhat-ky.md` ghi lịch sử lũy kế); nếu nội dung dài hơn, hãy tách thành các tệp nhỏ theo chủ đề.
- **Bảo mật:** Không bao giờ ghi API key, mật khẩu, token, đường dẫn nhạy cảm hoặc tên/SĐT bệnh nhân thật vào tài liệu.
- **Vòng lặp dọn dẹp:** Khi người dùng thả các tệp `.md` rời vào thư mục gốc và yêu cầu làm gọn, AI tự đọc nội dung từng tệp, chuyển vào đúng `docs/<nhom>/`, cập nhật `README.md` của thư mục đó và sửa mọi liên kết tham chiếu liên quan.
