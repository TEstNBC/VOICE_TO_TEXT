# Trợ lý bác sĩ – Luật chung cho mọi AI (Claude Code, Antigravity)

## Công nghệ đã chốt (không tự đổi)
- Next.js App Router, React, JavaScript (không TypeScript)
- Tailwind CSS v4: khai báo màu, font bằng @theme trong app/globals.css; KHÔNG tạo tailwind.config.js
- Font Be Vietnam Pro qua next/font/google, subsets ["vietnamese","latin"]
- PostgreSQL + Drizzle ORM, Better Auth, giọng nói: Soniox stt-rt-v6
- Hosting: VPS tại Việt Nam
- Tháng đầu (15/12/2026–14/1/2027) chưa lưu ca khám vào database
  - Ngoại lệ 1: văn bản chữ viết tay do bác sĩ chủ động bấm "Lưu văn bản" (bảng `handwriting_note`, khóa theo bác sĩ + mã ca, bác sĩ tự xóa được). Không lưu ảnh/PDF gốc hay tên tệp.
  - Ngoại lệ 2: nguồn ca khám lưu tạm cho connector Claude (bảng `case_source_temp`, và `hsba_draft` từ T69). Mã hoá, hết hạn sau tối đa 72 giờ kể từ lần lưu, tự xoá, xoá ngay khi bác sĩ duyệt, không đưa vào bản sao lưu (`pg_dump --exclude-table-data`). Chỉ dùng dữ liệu giả cho tới khi người phụ trách pháp lý duyệt.
  - Trước khi dùng dữ liệu thật (sau tháng đầu) phải có thời hạn tự xóa, tính cả bản sao lưu, và được người phụ trách pháp lý duyệt.

## Bảo mật (bắt buộc)
- Chỉ dùng dữ liệu giả. Dùng mã ca, không dùng tên bệnh nhân.
- API key chỉ ở server (.env). Trình duyệt chỉ nhận key tạm của Soniox qua /api/soniox-key, phải đăng nhập.
- Không lưu file âm thanh. Không log nội dung khám.
- Kiểm tra quyền "bác sĩ chỉ xem ca của mình" bằng một hàm dùng chung, có test.

## Cách làm việc
- Người dùng là người mới: trả lời tiếng Việt, giữ thuật ngữ tiếng Anh, comment tiếng Việt ở chỗ quan trọng.
- Mỗi lần một việc nhỏ. Cách đơn giản nhất. Không thêm thư viện nếu chưa hỏi.
- Thiếu thông tin quan trọng thì hỏi 1 câu, không đoán.
- Giao diện phải dùng được ở màn hình rộng 360px.
- Không báo "xong" khi chưa chạy lint, test, build.
- Git: mỗi việc (T3, T4...) làm trên một nhánh riêng (ví dụ `t3-soniox`), commit khi lint/test/build và soát đã đạt, rồi push nhánh đó và tạo Pull Request vào `main`.
- KHÔNG push thẳng lên `main`, KHÔNG tự merge PR (người dùng tự xem và bấm merge), không tự deploy.

## Tổ chức thư mục (bắt buộc — 1 nguồn ở `.claude/`, đồng bộ đa AI)
- Gốc dự án chỉ giữ tệp cấu hình bắt buộc và đúng 3 tệp `.md`: `README.md`, `AGENTS.md`, `CLAUDE.md` (hook `.claude/hooks/chan-ghi-goc.mjs` chặn cứng ghi sai ở gốc).
- Tệp `.md`: đặt vào `docs/01-tong-quan/` → `docs/99-ghi-chu/` và cập nhật 1 dòng vào `docs/README.md` theo `.claude/rules/docs/docs-placement.md` (giữ cố định `docs/ke-hoach.md`, `docs/nhat-ky.md`, `docs/giao-viec/`).
- Tệp khác `.md` (`.html`, ảnh, dữ liệu, script, migration, file tạm): đặt theo `.claude/rules/docs/asset-placement.md` (`docs/<nhóm>/`, `assets/`, `data/`, `scripts/`, `drizzle/`, `tmp/`). Không chắc thì hỏi 1 câu hoặc đưa vào `docs/99-ghi-chu/` / `tmp/`, không tự bịa thư mục mới.
- Khi sửa luật/skill/agent trong `.claude/`, chạy `npm run ai:sync` để sinh tự động sang `.agents/` và `.codex/` (không sửa tay tệp sinh ra).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
