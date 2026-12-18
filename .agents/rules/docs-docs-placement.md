---
description: Quy tắc phân ngăn tài liệu Markdown (01 -> 99) và cập nhật bảng index docs/README.md cho mọi AI.
---

<!-- AUTO-GENERATED từ .claude/ bởi scripts/sync-ai-config.mjs — KHÔNG SỬA TAY (nguồn: .claude/rules/docs/docs-placement.md) -->

# FILE 1/2 — `docs-placement.md` (Tệp `.md` vào đúng nhóm)

Mọi AI (Claude Code, Antigravity, Codex, Gemini) khi tạo mới, chỉnh sửa hoặc dọn dẹp tài liệu `.md` phải đặt đúng ngăn theo cấu trúc chuẩn `01` → `99` dưới đây.

## 1. Cấu trúc ngăn tài liệu `docs/`

```text
docs/
├── README.md         # index: mọi doc + 1 dòng mô tả (mở 1 file là thấy hết)
├── 01-tong-quan/     # overview: mục tiêu, phạm vi dự án
├── 02-ky-thuat/      # API, DB, kiến trúc, bảo mật/pháp lý, báo cáo kỹ thuật
├── 03-san-pham/      # PRD, spec, user story, lộ trình & chia việc
├── 04-van-hanh/      # cài đặt, deploy, runbook, backup
├── 05-mau/           # template, checklist, mẫu prompt tái dùng
├── 06-design/        # UI/UX, design system, sơ đồ & prototype .html
└── 99-ghi-chu/       # nháp, ghi chú, biên bản họp
```

### Ngoại lệ tương thích công cụ tự động của dự án
Ba đường dẫn sau được giữ cố định ngay trong `docs/` để tương thích với lệnh `/giao-viec` và `scripts/agy-giao-viec.ps1` (vẫn phải có dòng mô tả trong `docs/README.md`):
- `docs/ke-hoach.md` — Kế hoạch & tiêu chí nghiệm thu của việc đang chạy.
- `docs/nhat-ky.md` — Nhật ký lũy kế hoàn thành các việc `T0..Tn`.
- `docs/giao-viec/*.md` — Các bản brief giao việc độc lập cho `agy`.

## 2. Quy tắc đặt tên tệp

- Dùng **`kebab-case`, không dấu tiếng Việt**, mô tả rõ nội dung; thêm tiền tố ngày `YYYY-MM-DD-` cho báo cáo, biên bản hoặc sự cố:
  - Đúng: `2026-12-17-graph-report.md`, `bao-mat-va-rui-ro.md`, `huong-dan-khoi-tao.md`
  - Sai: `note.md`, `untitled.md`, `BaoCao Moi.md`

## 3. Ba nguyên tắc bắt buộc

1. **Cập nhật Index ngay lập tức:** Tạo, chuyển hoặc xóa tệp nào trong `docs/`, AI **bắt buộc cập nhật 1 dòng mô tả** cho tệp đó tại `docs/README.md`.
2. **Không tự bịa thư mục mới:** Không chắc tệp đi đâu? AI hỏi người dùng **1 câu**. Vẫn chưa rõ thì đặt vào `docs/99-ghi-chu/`. Tuyệt đối không tự đẻ thêm thư mục ngoài các ngăn `01` → `99`.
3. **Sạch gốc, gọn dòng & bảo mật y tế:**
   - Ở gốc dự án chỉ giữ đúng 3 tệp `.md` bắt buộc: `README.md`, `AGENTS.md`, `CLAUDE.md`.
   - Giữ mỗi tệp tài liệu mới `< 200` dòng (trừ `docs/nhat-ky.md` lũy kế); không ghi khóa API, mật khẩu hoặc tên/SĐT bệnh nhân thật.
