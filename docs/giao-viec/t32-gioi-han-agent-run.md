# T32: giới hạn chạy đồng thời cho /api/agent-runs

Đọc `AGENTS.md`, `app/api/agent-runs/route.js`, `lib/agents/agent-run-service.js`. Mỗi lượt chuỗi agent tốn tiền gọi model, nên **mỗi bác sĩ chỉ được có 1 lượt đang chạy**.

- File mới `lib/agents/run-limit.js`: hàm thuần/trạng thái trong bộ nhớ (một tiến trình server, comment rõ hạn chế khi chạy nhiều tiến trình), ví dụ `tryAcquireRun(userId, now)` trả hàm `release` hoặc `null`. Khóa quá hạn (ví dụ 5 phút) tự coi như đã nhả để không kẹt. `release` cũ không được nhả khóa của lượt mới.
- `route.js`: sau khi xác thực bác sĩ và đọc body, lấy khóa theo `user.id`; không lấy được → 429 `{ error: "Đang có một lượt chạy chuỗi agent, hãy đợi xong.", code: "AGENT_BUSY" }` kèm `Cache-Control: no-store`; luôn `release` trong `finally`.
- Kiểm tra giao diện đang hiện `body.error` cho phản hồi 429 (đọc `hooks/use-merge-draft.js`); nếu đã hiện đúng thì không sửa.
- Test mới `test/agent-run-limit.test.js` (node:test) cho run-limit.
- Không thêm thư viện, không log nội dung khám, mỗi file < 200 dòng. Không sửa file khác ngoài phạm vi.

Chạy `npm run lint` và `npm test`. Lưu ý: đây là git worktree nên 1 test "Tệp lạ không được nằm ở gốc dự án: .git" đỏ và `npm run build` không chạy được (node_modules là junction); đó là bình thường, không sửa.
