# Giao việc cho Antigravity (agy)

Thư mục này chứa các file brief: mô tả một việc đủ chi tiết để Antigravity làm độc lập. Luật chung vẫn là `AGENTS.md`.

## Cách giao việc tự động (khuyên dùng)

```powershell
powershell -File scripts/agy-giao-viec.ps1 -Brief docs/giao-viec/<viec>.md -Branch <ten-nhanh>
```

Script (`scripts/agy-giao-viec.ps1`) sẽ:
1. Từ chối chạy nếu các file đã theo dõi còn sửa dở, hoặc nếu `-Branch` là `main`.
2. `git fetch` rồi tạo nhánh việc từ `origin/main` mới nhất (không dùng `main` local vì có thể cũ).
3. Chạy `agy -p` với luật cho phép **chỉ áp dụng cho phiên đó** (`--settings`, không lưu vào cài đặt của agy).
4. In trạng thái và diff sau khi chạy xong.

### Quyền của Antigravity khi chạy kiểu này
- Được sửa và tạo file (`--mode accept-edits`).
- Được gọi công cụ MCP `codex_delegate` (`mcp(codex-router_codex-router/codex_delegate)`) của plugin **Agent Router** để giao việc đọc, phân tích, soạn nháp cho Codex CLI nhằm tiết kiệm hạn mức Antigravity. Quyền đọc/sửa của Codex do công tắc trên bảng điều khiển **Agent Router** quản lý (mặc định là `read-only` trừ khi người dùng bật chế độ Sửa mặc định). `--settings` chặn cứng `read_file` đối với `.env`, `.env.local`, `.env.production`, `.env.development` ở phía `agy`; dự án vẫn phải giữ nguyên tắc không để khóa bí mật ngoài `.env` và chỉ dùng dữ liệu giả.
- Chỉ được chạy ĐÚNG 8 lệnh: `git status --short`, `git diff`, `git diff --stat`, `git log --oneline -5`, `git branch --show-current`, `npm run lint`, `npm test`, `npm run build`.
- Luật của agy chỉ khớp chính xác từng lệnh (đã thử `*`, `**`, `:*`, regex: không cái nào hoạt động), nên `git add` / `git commit -m "..."` có tham số thay đổi không thể cho phép.
- Không được commit, push, tạo PR, `docker`, `db:push`, xóa file hay worktree. Chạy lệnh ngoài danh sách thì cả lượt bị hủy ("no output produced").
- KHÔNG dùng `--dangerously-skip-permissions`.

### Sau khi agy chạy xong
Người review (Claude Code) làm các bước sau, agy không làm:
1. Đọc diff, đối chiếu brief, kiểm tra không có file ngoài phạm vi.
2. Chạy lại `npm run lint`, `npm test`, `npm run build` (không tin báo cáo của agy).
3. Rebase lên `origin/main` nếu cần, thử trên database thật nếu việc liên quan.
4. Chạy reviewer độc lập, rồi mới commit, push và mở Pull Request. Người dùng tự bấm merge.

## Giao việc tự chuyển chuỗi (mặc định chỉ Claude)
```bash
node scripts/giao-viec-tu-chuyen.mjs --brief docs/giao-viec/<viec>.md --branch <nhanh> [--vai-tro code|test] [--co-agy] [--uu-tien claude|agy] [--thu] [--tiep-tuc]
```
- Mặc định chỉ dùng Claude: `sonnet` → `haiku`. Thêm `--co-agy` để bật agy, chạy sau claude: vai trò `code` = neon → carbon; vai trò `test` = carbon → neon.
- `--uu-tien agy` để agy chạy trước, bắt buộc kèm `--co-agy` (thiếu thì script báo lỗi).
- `--thu` chỉ in chuỗi sẽ chạy, không chạy agent nào.
- `--tiep-tuc` bỏ qua kiểm tra "còn thay đổi chưa commit" để chạy tiếp phần sửa dở (ví dụ sau khi hết chuỗi). Nên đứng sẵn trên đúng nhánh `--branch`; nếu không dùng cờ này thì commit/stash trước.
- Hết hạn mức được nhận ra qua chữ trong output (rate limit, quota exceeded, HTTP 429, resource_exhausted, hết token...; chỉ soi 4000 ký tự cuối). Model đó bị nghỉ 120 phút rồi thử model kế.
- Trạng thái nghỉ lưu ở `giao-viec-cooldown.json` trong thư mục tạm của hệ điều hành; xóa tệp để reset.
- Lượt agy dùng `-TiepTuc` nên làm tiếp phần sửa dở của lượt trước. Agent không commit/push.
- Sau khi chạy xong: đọc diff, chạy lại lint/test/build, rồi mới commit/push.

## Cách giao việc có người duyệt từng lệnh
Cần việc có `git commit`, `db:push` hoặc lệnh ngoài danh sách thì người dùng tự chạy trong terminal:

```bash
agy -i "Read AGENTS.md and docs/giao-viec/<viec>.md in the current directory, then carry out that brief exactly (stay on its branch, never touch main, do not merge). Reply in Vietnamese."
```

Khi `agy` hỏi quyền chạy lệnh, người dùng duyệt từng lệnh. Nếu drizzle-kit hỏi xác nhận xóa hoặc cắt dữ liệu thì chọn KHÔNG.

## Viết một brief tốt
Xem `t14-nhat-ky-admin-vao-db.md` và `t15-het-ghi-doi-access-denied.md`. Mỗi brief nên có: vấn đề, phạm vi (làm / không làm), thiết kế đã chốt, test bắt buộc, tiêu chí nghiệm thu, và nhắc giới hạn 200 dòng mỗi file.

## Những điều đã gặp khi giao việc
- `agy -p` trần (không có `--settings`) tự từ chối mọi lệnh terminal nên không làm được gì.
- Một lần agy đã xóa nhầm worktree của nhánh khác và định dạng lại code cũ không liên quan: vì vậy script không cho phép lệnh xóa và review luôn kiểm diff.
- Nhánh tạo từ `main` local cũ làm thiếu thay đổi mới (T14): đã sửa bằng `git fetch` + `origin/main`.
- Công cụ MCP trong chế độ `agy -p` mặc định ở trạng thái hỏi xác nhận (`Ask`), nên phải khai báo `mcp(codex-router_codex-router/codex_delegate)` trong `permissions.allow` của `--settings` thì `agy` mới tự động gọi được Codex Router.
