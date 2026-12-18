---
description: Quy tắc quản lý tài nguyên phi-Markdown (Asset Management) — định tuyến HTML, ảnh, media, dataset, script, migration và file tạm vào đúng thư mục.
---

# File 2 — Asset Management (Quy tắc cho tệp không phải `.md`)

Mọi AI (Antigravity, Claude Code, Codex, Gemini) khi tạo mới, lưu trữ hoặc dọn dẹp các tệp không phải Markdown (`.html`, ảnh, media, dataset, script, migration, file tạm...) phải đặt đúng vị trí theo bản đồ dưới đây.

## 1. Những gì ĐƯỢC PHÉP nằm ở thư mục gốc (`/`)

Ngoài các thư mục chuẩn và 3 tệp luật `.md` (`README.md`, `AGENTS.md`, `CLAUDE.md`), thư mục gốc **CHỈ** chứa các tệp cấu hình khung bắt buộc:
- Next.js / JS / Lint: `package.json`, `package-lock.json`, `next.config.mjs`, `jsconfig.json`, `eslint.config.mjs`, `proxy.js`
- Hạ tầng & CSDL: `docker-compose.yml`, `drizzle.config.js`, `.env.example`, `.env` (cục bộ, đã ignore), `.gitignore`

> **Cấm tuyệt đối:** Không để tệp `.html`, hình ảnh, `.sql`, `.csv`, `.json` dữ liệu rời, script `.ps1`/`.sh`, gói `.zip` hay thư mục kết quả phân tích nằm ở thư mục gốc.

## 2. Bản đồ định tuyến tài nguyên phi-Markdown

| Loại tệp / Tài nguyên | Thư mục đích | Quy tắc quan trọng |
| --- | --- | --- |
| **Prototype / Mockup HTML** | `assets/prototypes/` | Chứa các bản thiết kế tĩnh (`ban-bac-si.html`, `phong-kham-demo.html`). **Không** bỏ vào `public/` để tránh lộ trang mẫu ra internet. |
| **Báo cáo HTML / JSON nhẹ** | `assets/reports/` | Chỉ lưu báo cáo tĩnh gọn nhẹ (`< 200 KB`) cần chia sẻ qua Git. |
| **Báo cáo nặng / Cache công cụ** | `tmp/reports/` | Các bundle HTML/JSON sinh tự động `>= 200 KB` hoặc kèm cache (như `graphify-out/`) phải đặt vào `tmp/reports/` (đã `.gitignore`). |
| **Icon / Ảnh công khai trên Web** | `public/` | Chỉ đặt tài nguyên tĩnh mà ứng dụng Next.js thực sự nhúng công khai qua URL `/<ten-file>`. |
| **Hình ảnh / Media minh họa nội bộ** | `assets/media/` | Ảnh chụp màn hình hướng dẫn, sơ đồ kiến trúc không cần public ra URL web. |
| **Dataset / Dữ liệu mẫu kiểm thử** | `assets/datasets/` | Tệp `.json`, `.csv` dữ liệu giả rời phục vụ test/benchmark (dữ liệu ca giả cố định của app GĐ1 nằm ở `lib/sample-cases.js`). |
| **Script tiện ích & tự động hóa** | `scripts/` | Mọi script `.js`, `.mjs`, `.ps1`, `.sh` chạy dòng lệnh (`seed-demo.js`, `agy-giao-viec.ps1`). Hook riêng của Claude đặt ở `.claude/hooks/`. |
| **Migration cơ sở dữ liệu** | `drizzle/` | Tệp `.sql` và metadata sinh bởi `drizzle-kit` (`out: "./drizzle"` trong `drizzle.config.js`). Schema nguồn nằm ở `lib/db/schema.js`. |
| **File tạm (`tmp`), gói `.zip`, nháp** | `tmp/` | Gói nén `.zip`, bản sao lưu cũ (`tmp/archive/`), log/search tạm. Git bỏ qua toàn bộ ruột `tmp/*` trừ `tmp/README.md`. |
| **Mã nguồn & Kiểm thử ứng dụng** | `app/`, `components/`, `hooks/`, `lib/`, `test/` | Chỉ dùng JavaScript thuần (`.js`), tuyệt đối không tạo tệp `.ts`/`.tsx` hay `tailwind.config.*`. |

## 3. Luật tự mở rộng & chỉ dẫn `README.md`

- Mỗi thư mục tài nguyên (`assets/`, `assets/*`, `scripts/`, `drizzle/`, `tmp/`) đều phải có `README.md` ngắn gọn giải thích mục đích sử dụng.
- Nếu phát sinh loại tài nguyên mới chưa khớp bảng trên, hãy tạo thư mục con mới `assets/<loai-moi>/` kèm `README.md` và cập nhật `assets/README.md`.

## 4. Chốt chặn Bảo mật Y tế (Bắt buộc — Không ngoại lệ)

- **Không lưu dữ liệu khám ra đĩa:** Cấm lưu file âm thanh ghi âm, ảnh chụp chữ viết tay, PDF phiếu xét nghiệm hay tệp Word `.docx` xuất hồ sơ vào `assets/`, `public/`, `tmp/` hoặc bất kỳ thư mục nào.
- **Chỉ dùng dữ liệu giả:** Mọi dataset hay mẫu thử trong `assets/` chỉ được dùng mã ca giả (`CA-001`...), không chứa họ tên, SĐT, CCCD hay thông tin bệnh nhân thật.
