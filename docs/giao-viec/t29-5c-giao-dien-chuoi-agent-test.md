# T29 bước 5c (test): test giao diện chuỗi agent

Đọc `AGENTS.md`, `lib/agents/agent-run-view.js`, `components/doctor/agent-run-steps.js`, `components/doctor/merge-panel.js`, `components/doctor/doctor-workspace.js`, `hooks/use-merge-draft.js`, `app/page.js`, và `test/e2e-flow-audit.test.js` (xem cách repo kiểm tĩnh nguồn vì chưa có bộ test dựng React). Chỉ tạo file trong `test/`. Không cần trình duyệt, không gọi mạng. Mỗi file dưới 200 dòng (tách `test/agent-run-ui-edge.test.js` nếu cần).

## Ca test
1. `describeAgentRun(null)`, `{}`, steps rỗng, dữ liệu lạ (chuỗi, số, mảng): luôn trả đúng 5 dòng A1..A5 "Bỏ qua", không ném lỗi.
2. Chuỗi `ok` đủ 5 bước: nhãn tiếng Việt đúng theo từng agent, `statusLabel` "Xong", `tone: "ok"`, `seconds` làm tròn từ `durationMs` (ví dụ 1500 -> 1.5), `retried` đúng khi `attempts > 1`.
3. Bước `blocked` ("Bị chặn"), `timeout` ("Quá giờ"), `error`/`failed` ("Lỗi") và `tone: "alert"`.
4. `degraded: true` -> `summary` có câu cảnh báo "Một số nguồn không được xử lý"; `degraded: false` -> không có câu đó.
5. Tĩnh `hooks/use-merge-draft.js`: có tham số `endpoint` mặc định `/api/gop-ho-so`; có lọc danh sách trắng `agentRun` (chỉ `status`, `degraded`, `steps`, `agentId`, `durationMs`, `attempts`, `error`); `fetch` dùng biến `endpoint`, không cứng chuỗi; vẫn có `abort`, chặn bấm đúp qua ref.
6. Tĩnh `app/page.js`: truyền `agentChainEnabled` xuống `DoctorWorkspace`, lấy từ `isAgentChainEnabled`; **không** có `process.env` trong `components/` và `hooks/` (đã bỏ comment).
7. Tĩnh `merge-panel.js`: nút chuỗi agent chỉ render khi `agentChainEnabled`; nút cũ "✦ Gộp vào mẫu Word" vẫn còn; cả hai nút có `disabled` dựa trên cả hai trạng thái chạy; có nhãn "Đang chạy chuỗi agent...".
8. Tĩnh `doctor-workspace.js`: có hook thứ hai gọi `/api/agent-runs`; `abortEditingStreams` hủy cả hai; số dòng của mọi file mới/sửa dưới 200.
9. Tĩnh `agent-run-steps.js`: có `min-w-0`, `flex-wrap`, `break-words` (không tràn ở 360px); không dùng `dangerouslySetInnerHTML`; không in nội dung `error` thô ngoài nhãn đã ánh xạ.

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt. Báo cáo cuối tiếng Việt, ngắn.
