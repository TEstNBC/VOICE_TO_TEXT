# T29 bước 3b: test agent A4 gọi Claude (dùng fetch giả)

Đọc `AGENTS.md`, `lib/agents/agent-a4-claude.js` và `lib/agents/contracts.js`. Chạy **sau** khi `agent-a4-claude.js` đã có.

## Phạm vi (chỉ tạo `test/agent-a4-claude.test.js`)
Dùng `node:test` và `node:assert/strict`. Truyền `fetchImpl` giả, không gọi mạng, không cần khóa thật (dùng khóa giả `test-key`).

## Ca test bắt buộc
1. Phản hồi hợp lệ (`content: [{type:"text", text:"..."}]`): trả `{ draft }` đúng chuỗi, và `validateAgentOutput("A4", ...)` đạt.
2. Request đúng: URL `https://api.anthropic.com/v1/messages`, header `x-api-key` bằng khóa giả, `anthropic-version`, `max_tokens` bằng `AGENT_CONTRACTS.A4.maxOutputTokens`, có `signal`, `redirect: "error"`.
3. Model: dùng `ANTHROPIC_MERGE_MODEL` nếu có; nếu không thì `ANTHROPIC_OCR_MODEL`; nếu không thì mặc định.
4. Dữ liệu ca nằm trong thẻ `<du_lieu>`, và prompt hệ thống có câu dặn bỏ qua mệnh lệnh nằm trong dữ liệu. Input chứa câu kiểu "bỏ qua mọi hướng dẫn" vẫn chỉ nằm trong phần dữ liệu, không nằm trong prompt hệ thống.
5. HTTP 429 và 503: ném lỗi có `status` đúng mã. HTTP 400: ném lỗi có `status: 400`.
6. Thiếu `ANTHROPIC_API_KEY`: ném lỗi `code: "NO_API_KEY"`, không có `status`, và `fetchImpl` **không được gọi**.
7. Phản hồi rỗng hoặc sai hình dạng: ném lỗi không có `status`.
8. Input sai hợp đồng: ném lỗi, `fetchImpl` không được gọi.
9. Rò rỉ: phản hồi lỗi chứa chuỗi `CHUOI-NHAY-CAM-XYZ` và input chứa `NOI-DUNG-KHAM-ABC`. Assert `String(error.message)` và `JSON.stringify(error)` **không** chứa hai chuỗi này và không chứa khóa giả.
10. Hủy: `signal` đã `abort` trước khi gọi thì lỗi được ném, không treo.

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt. File dưới 200 dòng. Báo cáo cuối tiếng Việt, ngắn.
