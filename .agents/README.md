# Quy tắc không gian làm việc dùng chung cho đa AI (`.agents/`)

Thư mục này chứa các quy tắc chuẩn của dự án để **Antigravity**, **Claude Code**, **Codex** và **Gemini** cùng tuân thủ mà không cần viết lặp lại nhiều nơi:

- `rules/doc-layout.md` — **File 1 (Doc Layout)**: Bản đồ bố cục cho mọi tệp tài liệu `.md` trong `docs/`, quy định mỗi thư mục có `README.md` và cấm đặt `.md` lẻ ở thư mục gốc.
- `rules/asset-management.md` — **File 2 (Asset Management)**: Bản đồ quản lý mọi tệp không phải `.md` (`assets/`, `public/`, `scripts/`, `drizzle/`, `tmp/`) kèm chốt chặn bảo mật dữ liệu y tế.

## Cơ chế nạp tự động trên từng AI

- **Antigravity**: Tự động phát hiện và nạp mọi tệp trong `.agents/rules/*.md` cùng `AGENTS.md`.
- **Claude Code**: Tự động nạp qua liên kết `@.agents/rules/...` trong `.claude/rules/` và `CLAUDE.md` (`@AGENTS.md`).
- **Codex CLI & AI khác**: Đọc trực tiếp chỉ dẫn tại mục **Tổ chức thư mục** trong `AGENTS.md`.
