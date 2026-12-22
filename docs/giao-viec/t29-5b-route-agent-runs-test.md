# T29 bước 5b (test): test dịch vụ chạy chuỗi agent và route

Đọc `AGENTS.md`, `lib/agents/agent-run-service.js`, `lib/agents/agent-set.js`, `app/api/agent-runs/route.js`, `test/merge-*.test.js` (mẫu tài khoản bác sĩ/ca mẫu CA-001..CA-004, hàm đăng nhập giả) và `lib/cases.js`. Chạy **sau** khi các file trên có. Chỉ tạo file trong `test/`. Không gọi mạng, không cần `DATABASE_URL`, không import `lib/db/index.js`. Mỗi file test dưới 200 dòng (tách `test/agent-run-service-edge.test.js` nếu cần).

## Ca test cho `runAgentChainForUser` (tiêm `runChain` và `recordRun` giả)
1. Cờ tắt (không đặt, `false`, `1`): `404` `{ error: "Không tìm thấy." }`, `runChain` và `recordRun` **không** được gọi, và kết quả như nhau cả khi `user` là `null` (cờ kiểm tra trước xác thực).
2. Cờ bật nhưng chưa đăng nhập/không phải bác sĩ: dùng đúng mã trạng thái của `checkOcrDoctorAuth`.
3. Bác sĩ này xem ca của bác sĩ khác: `403`/`404` giống `getCaseForUser`; `runChain` không được gọi.
4. `doctorNote` khác rỗng: `400`; không có speech lẫn handwriting: `400`; `DEMO_MODE=true`: `400`; thiếu `ANTHROPIC_API_KEY`: `503` và thông báo **không** chứa chữ `ANTHROPIC`.
5. Đường thành công với `runChain` giả trả `{ status: "ok", degraded: false, steps: [...5 bước], draft: "- Ho khan 3 ngày [Nguồn: ghi âm]" }` và speech chứa đúng câu "Ho khan 3 ngày": `200`, `body` có đủ `mode: "live"`, `provider: "agent-chain"`, `draft`, `bulletCount`, `sourcesUsed`, `durationMs`, `agentRun`; `draft` đã qua `composeVietYDraft` (có tiêu đề/phần của bản nháp Việt Y như đường cũ).
6. Hậu kiểm vẫn bám dữ liệu gốc: `runChain` giả trả `draft` có dòng bịa không có trong dữ liệu đầu vào hoặc dòng thiếu `[Nguồn: ...]`: dòng đó bị loại; nếu không còn dòng nào thì `422`.
7. `blocked` -> `422`; `timeout` -> `504`; `error` -> `502`; mỗi nhánh kèm `agentRun.status` đúng và **không** có `draft`.
8. `agentRun.steps` chỉ chứa `agentId, status, durationMs, attempts, error?`; assert `JSON.stringify(body)` **không** chứa chuỗi nhạy cảm `NOI-DUNG-KHAM-ABC` được nhét vào `result` (`result.steps[0].draft`, `result.steps[0].text`, `error: "câu tiếng Việt tự do"` -> không xuất hiện trong phản hồi).
9. `recordRun` được gọi đúng 1 lần cho ca đã chạy chuỗi (cả ok, blocked, timeout, error) với `userId`, `caseRef`, `result`; **không** gọi cho các nhánh bị từ chối sớm (404, 400, 403).
10. `recordRun` ném lỗi hoặc trả `false`: phản hồi vẫn `200`/mã đúng, không ném ra ngoài.

## Ca test cho `createAgentSet`
11. A2 trả `labItems` từ `computedLabs` đúng hợp đồng (`validateAgentOutput("A2", ...)` đạt), A3 trả `handwritingText` của payload và không gọi `fetchImpl`; A1, A4, A5 là hàm.

## Ca test tĩnh cho route
12. Đọc `app/api/agent-runs/route.js` dạng văn bản (đã bỏ comment): cờ `AGENT_CHAIN_ENABLED` được kiểm tra **trước** `validateMergeRequestHeaders` và `getSessionUser`; có `Cache-Control: no-store`; `agent-run-service.js` và `agent-set.js` **không** import `lib/db`; `.env.example` có dòng `AGENT_CHAIN_ENABLED=false`.

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt. Báo cáo cuối tiếng Việt, ngắn: số ca, kết quả lint/test/build.
