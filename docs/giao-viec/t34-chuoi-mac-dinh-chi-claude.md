# T34: chuỗi tự chuyển mặc định chỉ dùng Claude

## Bối cảnh
Người dùng dặn (22/12/2026): không dùng model của `agy` nữa. Script T31 (`scripts/giao-viec-tu-chuyen.mjs`) hiện mặc định vẫn rơi sang `agy` khi Claude hết token.

## Việc cần làm
1. `scripts/giao-viec-chuoi.mjs` — `buildChain({ role, prefer, withAgy = false })`:
   - `withAgy` false: chỉ trả `claude:sonnet`, `claude:haiku` (cả role `code` và `test`).
   - `withAgy` true: giữ nguyên hành vi cũ (claude rồi agy, hoặc agy trước nếu `prefer: "agy"`).
   - `prefer: "agy"` mà `withAgy` false: ném lỗi tiếng Việt không dấu, ví dụ `"Uu tien agy can --co-agy"`.
2. `scripts/giao-viec-tu-chuyen.mjs`: thêm cờ `--co-agy` (đặt `withAgy = true`), truyền vào `buildChain`, cập nhật dòng hướng dẫn cách dùng ở đầu file.
3. `test/giao-viec-chuoi.test.js`: sửa test cũ cho đúng mặc định mới; thêm test: mặc định chỉ 2 runner claude (cả role test), `withAgy: true` ra đủ 4, `prefer agy` không có `withAgy` thì ném lỗi.
4. `docs/giao-viec/README.md` phần T31: ghi rõ mặc định chỉ Claude, thêm `--co-agy` để bật agy.

## Ràng buộc
- Không đổi hàm khác (`isQuotaError`, cooldown, `decideOutcome`).
- Mỗi file < 200 dòng. Comment tiếng Việt ở chỗ quan trọng.
- Không commit, không push, không đọc `.env`. Chạy `npm run lint` và `npm test` trước khi báo xong.

## Nghiệm thu
- `node scripts/giao-viec-tu-chuyen.mjs --brief docs/giao-viec/t34-chuoi-mac-dinh-chi-claude.md --branch x --thu` in đúng 2 runner claude.
- Thêm `--co-agy` thì in đủ 4.
- Lint, test đạt.
