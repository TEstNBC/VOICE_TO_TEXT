# Script Tiện ích & Tự động hóa (`scripts/`)

Thư mục này chứa các script chạy từ dòng lệnh phục vụ khởi tạo dữ liệu, giao việc và đồng bộ cấu hình đa AI:

- `sync-ai-config.mjs` — Sinh tự động rules, skills và agents từ nguồn duy nhất `.claude/` sang `.agents/` (Antigravity) và `.codex/` (Codex CLI) qua lệnh `npm run ai:sync`.
- `seed-demo.js` — Tạo/cập nhật 3 tài khoản mẫu (`admin@demo.local`, `bacsi1@demo.local`, `bacsi2@demo.local`) vào PostgreSQL từ `DEMO_PASSWORD` trong `.env` (`npm run db:seed`).
- `xoa-nguon-tam.mjs` — Xóa các bản ghi quá hạn trong hai bảng kho tạm `case_source_temp`, `hsba_draft` và nhật ký `mcp_call` cũ hơn 30 ngày (`npm run temp:purge`; chạy `npm run db:push` trước khi dùng bảng mới).
- `agy-giao-viec.ps1` — Giao một bản brief trong `docs/giao-viec/<viec>.md` cho Antigravity CLI (`agy`) chạy trên nhánh riêng với quyền chạy lệnh khóa chặt và chặn đọc `.env`.
- `giao-viec-tu-chuyen.mjs` — Giao brief `docs/giao-viec/<viec>.md` cho chuỗi agent (mặc định chỉ Claude, `--co-agy` thêm agy), tự chuyển sang model kế tiếp khi hết hạn mức; không commit, không push, không đọc `.env`.
- `giao-viec-chuoi.mjs` — Logic thuần (không chạy tiến trình) cho chuỗi trên: nhận biết lỗi hết hạn mức, dựng thứ tự model, lưu thời gian nghỉ; được `giao-viec-tu-chuyen.mjs` nạp vào.
- `thu-a4-that.mjs` — Người dùng tự chạy thử agent A4 với Claude thật trên dữ liệu giả `CA-001` (`node --env-file=.env scripts/thu-a4-that.mjs`); không in khóa API và không in nội dung lỗi từ nhà cung cấp.
- `thu-mcp.mjs` — Thử connector `/api/mcp` bằng access token của bác sĩ giả: `MCP_TOKEN=... node scripts/thu-mcp.mjs [--hien] [--ghi]` (không `--env-file`); gửi đủ header `Mcp-Protocol-Version`, `Mcp-Method`, `Mcp-Name`; không in token, mặc định chỉ in tên công cụ, `isError`, loại khối và số byte; `--ghi` ghi đè bản nháp Claude của ca bằng khung trống.
