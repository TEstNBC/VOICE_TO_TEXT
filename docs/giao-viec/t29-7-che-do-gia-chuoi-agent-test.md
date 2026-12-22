# T29 bước 7 (test): chế độ giả cho chuỗi agent

Đọc `AGENTS.md`, `lib/agents/agent-set-mock.js`, `lib/agents/agent-run-service.js`, `test/agent-run-service.test.js`, `test/agent-run-service-edge.test.js` (theo cùng cách giả `user`, `runChain`, `recordRun`). Chỉ tạo `test/agent-mock-chain.test.js` (dưới 200 dòng; tách `test/agent-mock-chain-edge.test.js` nếu cần). Không sửa code nguồn. Không gọi mạng thật; dữ liệu giả, ca CA-001.

Lưu ý: `test/agent-set-mock.test.js` (Neon đã viết) đã phủ một phần `createMockAgentSet`. **Không sửa file đó**; đọc nó trước và chỉ viết các ca CHƯA phủ vào `test/agent-mock-chain.test.js` (ưu tiên các ca 1 đến 6 về `runAgentChainForUser`).

## Ca test
1. Mock tắt (`AGENT_CHAIN_MOCK` vắng hoặc "false"): hành vi cũ giữ nguyên — thiếu `ANTHROPIC_API_KEY` → 503; `DEMO_MODE=true` → 400.
2. Mock bật + `AGENT_CHAIN_ENABLED=true`, KHÔNG có `ANTHROPIC_API_KEY`, `DEMO_MODE=true` hay false: trả 200, `mode: "demo"`, `provider: "agent-chain-mock"`, `draft` có nhãn `[Nguồn: ghi âm]`, `bulletCount > 0`, `agentRun.steps` có đủ A1..A5 trạng thái `ok`. Dùng `fetchImpl` giả ném lỗi nếu bị gọi để chứng minh không có mạng.
3. Mock bật nhưng `AGENT_CHAIN_ENABLED` tắt → vẫn 404 trước xác thực (cờ chính thắng).
4. Mock bật: quyền ca vẫn kiểm (bác sĩ không sở hữu ca → 403/404), `user` null/admin bị chặn, có ghi chú bác sĩ → 400, không có lời khám và chữ viết tay → 400.
5. Mock bật với chữ viết tay: `draft` chứa nhãn `[Nguồn: viết tay]`; nguồn không có dữ liệu thì không xuất hiện dòng/nhãn của nguồn đó.
6. A5 giả vẫn chạy lớp code thật: lời khám chứa SĐT 10 số hoặc câu kê đơn → chuỗi `blocked` → 422, không lọt `draft`.
7. `createMockAgentSet`: A1 với lời khám rỗng trả `points: []` không ném lỗi; mỗi ý ≤ 500 ký tự và tối đa 20 ý với lời khám rất dài; đầu ra từng agent qua `validateAgentOutput` đạt.
8. Tĩnh: `agent-set-mock.js` không chứa `fetch(`, `process.env`, `console.`, `import` từ `lib/db`; `.env.example` có dòng `AGENT_CHAIN_MOCK=false`; `agent-run-service.js` còn dưới 200 dòng.

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt. Báo cáo cuối tiếng Việt, ngắn.
