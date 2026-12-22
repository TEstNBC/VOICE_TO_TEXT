# T29 bước 2b: kiểm thử orchestrator

Đọc `AGENTS.md`, `lib/agents/orchestrator.js`, `lib/agents/mock-agents.js` và `lib/agents/contracts.js`. Việc này chạy **sau** khi `orchestrator.js` và `mock-agents.js` đã có.

## Mục tiêu
Viết `test/orchestrator.test.js` dùng `node:test` và `node:assert/strict`. Test không gọi mạng và không cần khóa API.

## Phạm vi (chỉ được tạo 1 file)
Chỉ tạo `test/orchestrator.test.js`. Không sửa `lib/`, không sửa `docs/` trừ khi cần thêm đúng một dòng vào `docs/README.md` (không cần thiết ở việc này).

## Các ca test bắt buộc
1. Chuỗi đầy đủ với mock trả `status: "ok"` và có `draft`.
2. Thứ tự: A1 chạy trước A2/A3; A2 và A3 chạy song song (kiểm tra bằng cách cả hai đều bắt đầu trước khi cái nào kết thúc); A4 chạy sau cả hai; A5 chạy cuối cùng.
3. A5 báo không đạt → `status: "blocked"` và **không có** `draft`.
4. Agent lỗi 503 lần đầu rồi thành công → retry đúng 1 lần, `attempts: 2`.
5. Agent lỗi 400 (lỗi đầu vào) → không retry, `attempts: 1`, trạng thái `error`.
6. Agent treo quá `timeoutMs` → trạng thái `timeout` cho bước đó, không chờ vô hạn.
7. Tổng thời gian vượt `GLOBAL_RUN_BUDGET_MS` (dùng giá trị nhỏ được truyền vào nếu hàm cho phép, hoặc dùng fake timer) → dừng với `status: "timeout"`.
8. Đầu vào sai hình dạng → lỗi kiểm tra, thông báo lỗi **không chứa** chuỗi giá trị đầu vào (kiểm tra bằng `assert.ok(!msg.includes(...))`).
9. `steps` không chứa văn bản khám (kiểm tra object `steps` không có chuỗi dài hơn 0 ký tự nào lấy từ input text).

## Tiêu chí nghiệm thu
- `node --test test/orchestrator.test.js` đạt hết.
- `npm run lint`, `npm test`, `npm run build` đều đạt.
- Mỗi file test dưới 200 dòng.

## Báo cáo cuối (tiếng Việt, ngắn)
Liệt kê số ca test, kết quả lint/test/build, và ca nào chưa kiểm chứng được.
