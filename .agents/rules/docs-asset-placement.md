---
description: Quy tắc định tuyến mọi tệp không phải Markdown (HTML, ảnh, dữ liệu, script, file tạm) và danh sách ngoại lệ cấm dời chỗ ở gốc dự án.
---

<!-- AUTO-GENERATED từ .claude/ bởi scripts/sync-ai-config.mjs — KHÔNG SỬA TAY (nguồn: .claude/rules/docs/asset-placement.md) -->

# FILE 2/2 — `asset-placement.md` (Mọi tệp không phải `.md`)

Gốc dự án chỉ còn các tệp **bắt buộc phải ở gốc**. Mọi tệp khác phải vào đúng thư mục của nó.

## 1. Bảng định tuyến tệp không phải `.md`

| Loại tệp | Đặt ở | Lưu ý dự án Trợ lý bác sĩ |
| --- | --- | --- |
| `.html` sơ đồ, prototype, report cho người xem | `docs/<nhóm>/` | Giao diện mẫu ở `docs/06-design/`, report kỹ thuật nhẹ ở `docs/02-ky-thuat/`. **Không** bỏ vào `public/` để tránh lộ trang mẫu ra internet. |
| Ảnh, logo, video nội bộ dùng lâu dài | `assets/` | Riêng icon tĩnh mà giao diện Next.js nhúng qua URL gốc `/<file>` đặt tại `public/`. |
| `.json`, `.csv`, `.xml` là **DỮ LIỆU** rời | `data/<nguồn>/` | Chỉ dùng dữ liệu giả theo mã ca (`CA-001`...), cấm PII thật. Dữ liệu ca mẫu cố định của code GĐ1 ở `lib/sample-cases.js`. |
| Script tiện ích chạy dòng lệnh | `scripts/` | Ví dụ: `seed-demo.js`, `agy-giao-viec.ps1`, `sync-ai-config.mjs`. |
| SQL migration cơ sở dữ liệu | `drizzle/` | Khớp `out: "./drizzle"` trong `drizzle.config.js` (schema nguồn ở `lib/db/schema.js`). |
| File tải về, gói `.zip`, cache nặng, file tạm | `tmp/` hoặc `downloads/` | Bắt buộc nằm trong `.gitignore`. |
| `.next/`, `out/`, `build/`, `dist/`, `coverage/`, `*.log` | Thư mục build | Sinh tự động khi build/test, nằm trong `.gitignore`. |

## 2. NGOẠI LỆ QUAN TRỌNG NHẤT — Tệp AI không được dời chỗ

Di chuyển nhầm các tệp/thư mục khung dưới đây sẽ làm gãy build hoặc hỏng công cụ AI:
- `.claude/**`, `.agents/**`, `.codex/**` — skills, rules, hooks, agents
- `package.json`, `package-lock.json` — khai báo gói & khóa phiên bản Node.js
- `jsconfig.json`, `next.config.mjs`, `eslint.config.mjs`, `proxy.js`, `drizzle.config.js` — cấu hình Next.js / ESLint / Drizzle ở gốc
- `docker-compose.yml` (và `Dockerfile*`, `docker-compose*.yml`, `Makefile` nếu có) — hạ tầng container
- `.github/**` — cấu hình CI/CD (nếu có)
- `.env*`, `.gitignore`, `LICENSE`, `README.md`, `AGENTS.md`, `CLAUDE.md`
- Thư mục mã nguồn & kiểm thử chuẩn Next.js: `app/**`, `components/**`, `hooks/**`, `lib/**`, `public/**`, `test/**`

## 3. Chốt chặn khi phân vân & Bảo mật y tế

- **Không chắc tệp đi đâu?** AI hỏi người dùng **1 câu**. Vẫn không rõ thì đưa vào `docs/99-ghi-chu/` hoặc `tmp/`. Không tự bịa thư mục mới.
- **Bảo mật bắt buộc (`AGENTS.md`):** Cấm lưu file âm thanh ghi âm khám bệnh, ảnh chụp chữ viết tay, PDF xét nghiệm hay tệp `.docx` xuất hồ sơ xuống đĩa ở bất kỳ thư mục nào, trừ bản mã hoá trong bảng `case_source_temp` theo Ngoại lệ 2 của `AGENTS.md`.
- **Khi dọn gốc đã lỡ bừa:** Liệt kê mọi tệp lạc ở gốc thành bảng `file | nội dung | đích đến | tên mới (kebab-case)` và **DỪNG chờ người dùng duyệt** trước khi di chuyển hoặc xóa.
