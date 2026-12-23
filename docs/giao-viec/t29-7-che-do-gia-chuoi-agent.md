# T29 bước 7: chế độ giả cho chuỗi agent (thử giao diện không cần khóa Claude)

Đọc `AGENTS.md`, `lib/agents/agent-run-service.js`, `agent-set.js`, `mock-agents.js`, `agent-a5-safety.js`, `claude-client.js`, `lib/merge/bullet-sanitizer.js` (xem `sanitizeAndValidateMergedBullets`, `isGroundedInInput`), `.env.example` và `test/agent-run-service.test.js`.

## Mục tiêu
Khi bật cờ `AGENT_CHAIN_MOCK=true` (cùng `AGENT_CHAIN_ENABLED=true`), nút "🧪 Gộp bằng chuỗi agent (thử nghiệm)" chạy đủ A1..A5 **bằng bộ agent giả chạy cục bộ, không gọi mạng, không cần `ANTHROPIC_API_KEY`**, và vẫn đổ kết quả vào Tờ mẫu Word như chuỗi thật. Bộ giả phải đi qua đúng đường hậu kiểm hiện có (`sanitizeAndValidateMergedBullets` rồi `composeVietYDraft`) nên bác sĩ thử được cả giao diện lẫn bảng trạng thái bước. Mặc định cờ tắt.

## Việc cần làm
1. **`lib/agents/agent-set-mock.js` (mới):** `createMockAgentSet({ payload })` trả `{ A1..A5 }` đúng hợp đồng `AGENT_CONTRACTS`, không import fetch/mạng/DB, không log:
   - A1: tách `input.speechText` thành các câu/ý ngắn (tối đa 20 ý, mỗi ý ≤ 500 ký tự, giữ nguyên chữ của lời khám để qua bước kiểm bám nguồn, không bịa), trả `{ points }`. Lời khám rỗng → `points: []` (không lỗi).
   - A2 và A3: chuyển tiếp xét nghiệm và chữ viết tay từ `payload` giống `agent-set.js` hiện tại (tái dùng hàm ánh xạ nếu có thể export chung; nếu phải copy thì chỉ phần nhỏ).
   - A4: dựng `draft` từ `points` và `handwritingText` theo đúng định dạng mỗi dòng `- <nội dung> [Nguồn: ghi âm]` (lời khám) và `- <nội dung> [Nguồn: viết tay]` (mỗi dòng chữ viết tay, bỏ dấu `[?]`), **chỉ dùng nguồn có dữ liệu**; không thêm câu nào ngoài dữ liệu đầu vào.
   - A5: chạy lớp code của A5 thật. Cách gọn: gọi `createA5Safety({ env: { ANTHROPIC_API_KEY: "mock" }, fetchImpl })` với `fetchImpl` giả trả về phản hồi đúng hình dạng Anthropic Messages (`{ ok: true, status: 200, json: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: "{\"passed\":true,\"issueCodes\":[]}" }] }) }`), để lớp code chặn PII/kê đơn vẫn hoạt động thật còn lớp Claude được thay bằng bản giả. Nếu cách này không khả thi hãy báo rõ lý do trong báo cáo thay vì đoán.
2. **`lib/agents/agent-run-service.js` (hiện 184 dòng, phải còn dưới 200; tách hàm ra file mới nếu cần):**
   - Thêm `isAgentChainMock(env)`: `AGENT_CHAIN_MOCK` bằng "true" (không phân biệt hoa thường, bỏ khoảng trắng).
   - Ở bước 4: nếu mock bật thì **bỏ qua** kiểm `DEMO_MODE` và `ANTHROPIC_API_KEY`; nếu mock tắt thì giữ nguyên hành vi cũ.
   - Mock bật → `agents = createMockAgentSet({ payload })`; ngược lại như cũ. Mọi kiểm tra khác (cờ AGENT_CHAIN_ENABLED trước tiên, đăng nhập, quyền ca, ghi chú bác sĩ, nguồn rỗng, hậu kiểm, ghi metadata) giữ NGUYÊN.
   - Phản hồi thành công khi mock: `mode: "demo"`, `provider: "agent-chain-mock"` (để huy hiệu giao diện hiện Demo); khi không mock vẫn `mode: "live"`, `provider: "agent-chain"`.
3. **`.env.example`:** thêm `AGENT_CHAIN_MOCK=false` kèm comment tiếng Việt: "true = chuỗi agent chạy bộ giả cục bộ, không gọi Claude, dùng để thử giao diện".
4. Không sửa giao diện (hook hiện đã đọc `mode`/`provider` từ phản hồi). Không thêm thư viện. Không `console.*`. Mỗi file dưới 200 dòng.

## Nghiệm thu
`npm run lint`, `npm test` (không làm hỏng test hiện có) và `npm run build` đạt. Báo cáo cuối tiếng Việt, ngắn: file đã sửa/tạo, kết quả lint/test/build, điều chưa kiểm chứng.
