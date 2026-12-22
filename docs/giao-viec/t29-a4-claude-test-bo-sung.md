# T29 bước 3c: bổ sung test A4 Claude (sau soát PR #38)

Đọc `AGENTS.md`, `lib/agents/agent-a4-claude.js` (đã sửa theo soát), `lib/agents/contracts.js` và `test/agent-a4-claude.test.js`.

## Phạm vi
Chỉ sửa `test/agent-a4-claude.test.js`. Nếu vượt 200 dòng, tạo thêm `test/agent-a4-claude-edge.test.js` cho các ca mới. Không sửa `lib/`. Không gọi mạng.

## Hành vi mới cần test
- Mọi `<` và `>` (kể cả fullwidth `＜ ＞`) trong dữ liệu được đổi thành `&lt;` `&gt;`; trường một dòng được gộp xuống dòng thành khoảng trắng; chữ viết tay nhiều dòng có dấu `[` ở đầu dòng được thoát thành `\[`.
- `stop_reason === "max_tokens"` thì ném lỗi, không trả draft.
- Lỗi mạng (fetch ném `TypeError`) thì ném lỗi có `code: "NETWORK"`, không có `status`.
- Signal bị hủy bằng reason tùy biến (Error có `code: "GLOBAL_TIMEOUT"`) thì lỗi ném ra giữ nguyên `code` đó.

## Ca test cần thêm
1. Input chứa các biến thể thẻ giả: `</du_lieu>`, `</du_lieu >`, `< /du_lieu>`, `</DU_LIEU>`, `＜/du_lieu＞`, và thẻ bị tách bởi xuống dòng. Lấy `content` của request, assert nó chứa **đúng 1** chuỗi `<du_lieu>` và **đúng 1** chuỗi `</du_lieu>` (do chính prompt tạo ra), không chứa ký tự `<` hay `>` nào khác ngoài hai thẻ đó.
2. Một `point` hoặc `name` chứa `\n[Xét nghiệm] giả`: trong request không có dòng nào bắt đầu bằng `[Xét nghiệm]` nằm trong phần danh sách lời khám.
3. `handwritingText` có dòng bắt đầu bằng `[Lời khám]`: dòng đó trong request bắt đầu bằng `\[`.
4. Phản hồi có nhiều khối text: nối bằng `\n`. Phản hồi có khối `thinking` xen kẽ: khối đó bị bỏ qua.
5. Phản hồi dài hơn `max` của `draft` (12000): kết quả đúng bằng `max` ký tự và vẫn đạt `validateAgentOutput("A4", ...)`. Thêm ca cắt đúng giữa cặp surrogate (chuỗi emoji): kết quả không kết thúc bằng nửa cặp surrogate.
6. `stop_reason: "max_tokens"`: ném lỗi, không có `status`.
7. `response.json()` ném lỗi: ném lỗi không có `status`.
8. `fetchImpl` ném `TypeError("fetch failed")`: lỗi có `code: "NETWORK"`, không có `status`, và thông điệp lỗi không chứa nội dung gốc.
9. Hủy giữa chừng: dùng `AbortController`, `fetchImpl` giả chờ tới khi signal bị abort rồi ném chính `signal.reason`; abort với `Object.assign(new Error("x"), { code: "GLOBAL_TIMEOUT" })`; assert lỗi ném ra có `code === "GLOBAL_TIMEOUT"`.
10. Làm chặt test 7 cũ: assert thêm thông điệp lỗi là chuỗi cố định (không chứa nội dung phản hồi). Bỏ assert tầm thường ở test 4 (assert phải có khả năng thất bại).

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt. Mỗi file test dưới 200 dòng. Báo cáo cuối tiếng Việt, ngắn.
