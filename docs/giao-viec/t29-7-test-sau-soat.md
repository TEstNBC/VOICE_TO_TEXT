# T29 bước 7 (test sau soát): chế độ giả không ghi metadata, bị chặn ở production, có nhãn giả lập

Đọc `AGENTS.md`, `lib/agents/agent-run-service.js` (`isAgentChainMock`, bước 8 ghi metadata, `buildMockNoticeBullet`), `lib/agents/agent-set-mock.js`, `.env.example`, và `test/agent-mock-chain.test.js`, `test/agent-set-mock.test.js`, `test/agent-run-service-edge.test.js` (nơi có ca "5. chạy đủ A1..A5 cục bộ...").

## Hành vi MỚI sau soát
1. Chế độ giả KHÔNG gọi `recordRun` (để lần chạy giả không lẫn vào bảng `agent_run` và trang giám sát).
2. `isAgentChainMock(env)` trả `false` khi `env.NODE_ENV === "production"` (không phân biệt hoa thường, bỏ khoảng trắng), dù `AGENT_CHAIN_MOCK=true`.
3. Ở chế độ giả, `draft` trả về có thêm một ý đầu: `- [BẢN GIẢ LẬP, không phải kết quả của Claude] [Nguồn: <nguồn đang bật đầu tiên>]`.

## Việc cần làm (chỉ sửa trong `test/`; không sửa code nguồn)
A. **Sửa 4 test đang lỗi** cho khớp hành vi mới (đừng nới lỏng ý nghĩa gốc):
   - `test/agent-mock-chain.test.js` ca 2 và ca 6: `recordCalls` phải bằng 0 ở chế độ giả (kể cả khi chuỗi bị chặn 422).
   - `test/agent-mock-chain.test.js` ca 5: không còn khẳng định "không có chữ `viết tay` ở đâu cả"; thay bằng: dòng nội dung của nguồn không có dữ liệu không xuất hiện (không có dòng `- ... [Nguồn: viết tay]` chứa chữ viết tay) — ý nhãn giả lập là ngoại lệ hợp lệ.
   - `test/agent-run-service-edge.test.js` ca 5: `recordCalls` bằng 0 ở chế độ giả.
B. **Thêm ca mới** vào `test/agent-mock-chain-review.test.js` (file mới, dưới 200 dòng, không đụng file cũ ngoài mục A):
   1. `isAgentChainMock({ AGENT_CHAIN_MOCK: "true", NODE_ENV: "production" })` là `false`; với `"Production "` cũng `false`; với `NODE_ENV: "development"` hoặc không có `NODE_ENV` là `true`.
   2. Gọi `runAgentChainForUser` với `env` có `AGENT_CHAIN_ENABLED=true`, `AGENT_CHAIN_MOCK=true`, `NODE_ENV=production` và KHÔNG có khóa: phải đi nhánh thật, trả 503 (hoặc 400 nếu `DEMO_MODE=true`), không trả 200 và không dùng bộ giả.
   3. Chế độ giả thành công: `draft` chứa đúng chuỗi `BẢN GIẢ LẬP, không phải kết quả của Claude` đúng 1 lần; nhãn nguồn của ý đó khớp nguồn đang bật.
   4. Chế độ giả với `recordRun` ném lỗi: vẫn 200 và `recordRun` không bị gọi.
   5. Chế độ thật (mock tắt, `runChain` giả trả `ok` với draft hợp lệ, có khóa giả): `recordRun` vẫn được gọi đúng 1 lần và `draft` KHÔNG chứa chữ `BẢN GIẢ LẬP`.
   6. `buildMockNoticeBullet()` không đối số, hoặc với `"  "`, dùng nguồn mặc định `ghi âm`; kết quả luôn bắt đầu bằng `- ` và kết thúc bằng `]`.
   7. Tĩnh `.env.example`: có dòng `AGENT_CHAIN_MOCK=false` và có cảnh báo nhắc `NODE_ENV=production`.

## Nghiệm thu
`npm run lint`, `npm test` (toàn bộ 466+ test phải đạt), `npm run build` đạt. Mỗi file dưới 200 dòng. Báo cáo cuối tiếng Việt, ngắn.
