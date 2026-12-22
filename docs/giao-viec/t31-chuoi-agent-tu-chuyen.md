# T31: hai chuỗi agent (Claude và agy) tự chuyển qua lại khi hết token

Mục tiêu: một lệnh giao việc duy nhất; nếu model đầu hết hạn mức thì tự thử model kế tiếp, hết chuỗi này thì sang chuỗi kia. Chỉ dùng Node có sẵn, **không thêm thư viện**. Mỗi file dưới 200 dòng, comment tiếng Việt chỗ quan trọng, không `console.log` nội dung khám (chỉ in trạng thái chạy).

## Hai chuỗi (thứ tự mặc định, đổi bằng cờ)
- Chuỗi **claude**: `claude -p` với model `sonnet` rồi `haiku`.
- Chuỗi **agy**: vai trò `code` → `gemini-4-neon-medium` rồi `gemini-4-carbon-medium`; vai trò `test` → ngược lại (carbon trước).
- `--uu-tien claude` (mặc định): chuỗi claude trước rồi chuỗi agy. `--uu-tien agy`: ngược lại.

## File 1: `scripts/giao-viec-chuoi.mjs` (logic thuần, dễ test, export các hàm sau)
- `isQuotaError(text)`: true nếu có dấu hiệu hết hạn mức, không phân biệt hoa thường: `quota`, `rate limit`, `usage limit`, `limit reached`, `exhausted`, `resource_exhausted`, `429`, `too many requests`, `out of credits`, `out of tokens`, `credit balance`, `insufficient`, `hết hạn mức`, `hết token`, `hết lượt`. Chuỗi rỗng hoặc không phải chuỗi → false.
- `buildChain({ role = "code", prefer = "claude" })`: trả mảng `{ engine, model, key }` với `key = engine + ":" + model`. `role` chỉ `code` hoặc `test`, `prefer` chỉ `claude` hoặc `agy`, giá trị khác → ném lỗi. Thứ tự như mục "Hai chuỗi".
- `markCooldown(state, key, now, minutes = 120)`: trả object trạng thái MỚI (không sửa object cũ) có `state[key] = now + minutes * 60000`.
- `isCoolingDown(state, key, now)`: true nếu `state[key] > now`.
- `pickRunnable(chain, state, now)`: bỏ các phần tử đang cooldown; nếu **tất cả** đang cooldown thì trả nguyên `chain` (thử lại, vì người dùng có thể đã nạp thêm).
- `decideOutcome({ exitCode, output, changed })`: `"ok"` nếu `exitCode === 0 && changed`; ngược lại `"quota"` nếu `isQuotaError(output)`; còn lại `"failed"`.
- `loadCooldown(file)` đọc JSON (lỗi hoặc không có file → `{}`), `saveCooldown(file, state)` ghi JSON. Tệp trạng thái do script chính đặt ở thư mục tạm của hệ điều hành, không phải trong dự án.

## File 2: `scripts/giao-viec-tu-chuyen.mjs` (script chính)
Cách dùng: `node scripts/giao-viec-tu-chuyen.mjs --brief docs/giao-viec/<viec>.md --branch <nhanh> [--vai-tro code|test] [--uu-tien claude|agy] [--thu]`
1. Từ chối nếu thiếu `--brief`/`--branch`, file brief không tồn tại, nhánh là `main`/`master`, hoặc file đã theo dõi còn sửa dở/đã stage (kiểm tra **một lần ở đầu**).
2. `git fetch origin main`, rồi chuyển sang nhánh nếu đã có, ngược lại `git checkout -b <nhanh> origin/main --no-track`.
3. `--thu`: chỉ in chuỗi sẽ chạy (sau khi lọc cooldown) rồi thoát, không chạy gì.
4. Với từng phần tử của `pickRunnable(...)`: chụp ảnh trạng thái cây (băm sha1 của `git status --short` + `git diff`), chạy runner (tối đa 30 phút, quá hạn thì giết tiến trình), chụp lại, `changed = ảnh trước khác ảnh sau`, gọi `decideOutcome`. `ok` → dừng; `quota` → `markCooldown` + lưu + in "hết hạn mức, chuyển sang ..." rồi thử phần tử kế; `failed` → in lý do và thử phần tử kế (không cooldown). Hết chuỗi mà chưa `ok` → thoát mã 1 và nhắc rằng lượt trước có thể đã để lại sửa dở trong cây.
5. Runner **agy**: `powershell -NoProfile -File scripts/agy-giao-viec.ps1 -Brief <brief> -Branch <nhanh> -Model <model> -TiepTuc`.
6. Runner **claude**: ghi file settings JSON tạm (thư mục tạm hệ điều hành, xóa trong `finally`) với `permissions.allow` = `Read`, `Edit`, `Write`, `Glob`, `Grep`, `Bash(npm run lint)`, `Bash(npm test)`, `Bash(npm run build)`, `Bash(git status:*)`, `Bash(git diff:*)`, `Bash(git log:*)`, `Bash(git branch --show-current)`; `permissions.deny` = `Read(./.env)`, `Read(./.env.local)`, `Read(./.env.production)`, `Read(./.env.development)`, `Bash(git commit:*)`, `Bash(git push:*)`, `Bash(git checkout:*)`, `Bash(gh:*)`, `Bash(rm:*)`. Chạy `claude -p --model <model> --permission-mode acceptEdits --settings <file>` (trên Windows dùng `shell: true` vì `claude` là `.cmd`), **prompt đưa qua stdin** để khỏi lỗi trích dẫn. Prompt (tiếng Anh, chỉ ASCII): đọc `AGENTS.md` và brief, làm đúng brief trên nhánh hiện tại, chỉ sửa/tạo file, không commit, chạy lint/test/build khi xong, báo cáo tiếng Việt ngắn.
7. Cuối cùng in `git status --short`, `git diff --stat` và nhắc: người review đọc diff, chạy lại lint/test/build, rồi mới commit/push (agent không commit).
Giữ nguyên nguyên tắc an toàn của `agy-giao-viec.ps1`: không `--dangerously-skip-permissions`, không đọc `.env`, không push, không merge.

## File 3: sửa `scripts/agy-giao-viec.ps1`
Thêm tham số `[switch]$TiepTuc`. Khi bật thì **bỏ qua hai bước kiểm tra "còn thay đổi chưa commit"** (để agy làm tiếp phần sửa dở của lượt trước). Mặc định (không bật) giữ nguyên hành vi cũ. Cập nhật dòng "Cách dùng" ở đầu file.

## File 4: cập nhật `docs/giao-viec/README.md`
Thêm một mục ngắn (dưới 15 dòng) "Giao việc tự chuyển chuỗi (Claude ↔ agy)": lệnh, hai chuỗi, cờ, cách nhận biết hết hạn mức, tệp trạng thái cooldown ở thư mục tạm (xóa tệp để reset), và việc cần làm sau khi chạy xong. Không tạo thêm file `.md` mới.

## Cách làm
Làm trên nhánh `t31-chuoi-agent-tu-chuyen`. Không commit, không push. Chạy `npm run lint` khi xong. KHÔNG viết test (có agent khác viết `test/giao-viec-chuoi.test.js` song song, nên giữ đúng tên và chữ ký hàm ở trên). Tự chạy thử `node scripts/giao-viec-tu-chuyen.mjs --brief docs/giao-viec/t31-chuoi-agent-tu-chuyen.md --branch t31-chuoi-agent-tu-chuyen --thu` (cờ `--thu` không chạy agent nào) và dán kết quả vào báo cáo.
