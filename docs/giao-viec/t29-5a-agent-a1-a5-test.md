# T29 bước 5a (test): test client Claude, A1, A5 và cập nhật test A4

Đọc `AGENTS.md`, `lib/agents/claude-client.js`, `lib/agents/agent-a1-claude.js`, `lib/agents/agent-a5-safety.js`, `lib/agents/agent-a4-claude.js` và các test hiện có `test/agent-a4-claude.test.js`, `test/agent-a4-claude-edge.test.js`. Chạy **sau** khi các file trên đã có. Chỉ sửa/tạo file trong `test/`. Không gọi mạng; dùng `fetchImpl` giả và khóa giả `test-key`. Mỗi file test dưới 200 dòng.

## Việc cần làm
1. **Sửa test A4** cho đúng prompt mới (định dạng `- ... [Nguồn: ghi âm|viết tay]`, không còn nhãn `[Lời khám]`; dữ liệu vẫn trong `<du_lieu>`; PII như số điện thoại đã bị che trước khi gửi). Không nới lỏng assert; assert phải khớp hành vi mới.
2. **`test/claude-client.test.js` (mới):** request đúng (URL, header, `max_tokens`, `signal`, `redirect: "error"`); chọn model theo thứ tự env; HTTP 429/503/400 giữ `status`; thiếu khóa `NO_API_KEY` và không gọi `fetchImpl`; lỗi mạng `NETWORK`; `max_tokens` ném lỗi; phản hồi rỗng/sai hình dạng; hủy giữa chừng giữ reason; thông điệp lỗi không chứa nội dung phản hồi/khóa; `escapeAngles` xử lý `＜/du_lieu＞`.
3. **`test/agent-a1-claude.test.js` (mới):** `speechText` rỗng -> `{ points: [] }` và `fetchImpl` không được gọi; trả mảng JSON (có và không có khối ```json) -> `points` đúng; cắt theo `max` của hợp đồng; JSON hỏng -> lỗi không có `status`; SĐT/CCCD trong lời khám bị che trong request gửi đi; thẻ `<du_lieu>` giả bị vô hiệu hóa; kết quả đạt `validateAgentOutput("A1", ...)`.
4. **`test/agent-a5-safety.test.js` (mới):** draft có SĐT -> `passed:false` + `PII_FOUND` và **không gọi** `fetchImpl`; draft có câu kê đơn/chẩn đoán -> `RX_OR_DIAGNOSIS` và không gọi mạng; draft sạch và Claude trả `{"passed":true,"issueCodes":[]}` -> `passed:true`; Claude trả `passed:true` kèm `issueCodes` không rỗng -> `passed:false`; mã lạ bị bỏ khỏi `issueCodes`; `passed:true` kèm mã lạ -> `passed:false`; `passed:false` mà mọi mã đều lạ -> `issueCodes` là `["OTHER"]`; phản hồi không phân tích được -> `passed:false` + `A5_UNPARSEABLE`; lỗi HTTP 503 được ném lại (có `status`), không tự cho qua; kết quả đạt `validateAgentOutput("A5", ...)`.

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt. Báo cáo cuối tiếng Việt, ngắn: số ca, kết quả lint/test/build.
