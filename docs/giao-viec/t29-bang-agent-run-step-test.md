# T29 bước 4b: test bảng agent_run/agent_step và bộ ghi

Đọc `AGENTS.md`, `lib/db/schema.js`, `lib/agents/run-recorder.js`. Chạy **sau** khi `run-recorder.js` đã có. Chỉ tạo `test/agent-run-recorder.test.js` (vượt 200 dòng thì tách `test/agent-run-schema.test.js`). Không gọi DB thật, không cần `DATABASE_URL`.

## Ca test bắt buộc
1. **Schema chỉ metadata:** dùng `getTableColumns` (từ `drizzle-orm`) lấy danh sách cột của `agentRun` và `agentStep`, assert bằng đúng tập tên cột mong đợi; assert **không** có cột tên chứa `text`, `content`, `draft`, `speech`, `note`, `name`, `email`, `message`.
2. `buildAgentRunRows` với kết quả `ok`: `run.status = "done"`, đủ 5 dòng `steps` theo A1..A5, `degraded` được giữ.
3. Ánh xạ trạng thái: `blocked -> "blocked"`; `error` và `timeout -> "failed"`; bước `timeout`/`error`/`blocked -> "failed"`.
4. Agent không có trong `steps` được thêm dòng `skipped`.
5. **Danh sách trắng:** truyền `result` chứa thêm `draft: "NOI-DUNG-KHAM-ABC"`, `text`, `output` ở cấp kết quả và cấp từng bước; assert `JSON.stringify({run, steps})` **không** chứa `NOI-DUNG-KHAM-ABC`.
6. `errorCode` chứa ký tự lạ hoặc dài hơn 60: ghi `INVALID_ERROR`; `fields.glucose` hợp lệ giữ nguyên.
7. `caseRef` sai (khoảng trắng, dài hơn 64, có tên người dạng "Nguyen Van A"): ném lỗi và thông báo lỗi không chứa giá trị đã truyền.
8. `createId` được gọi cho từng dòng, id không trùng; `steps[i].runId === run.id`.
9. `saveAgentRun` với `db` giả (`transaction(fn)` gọi `fn(tx)` với `tx.insert(table).values(rows)` ghi lại lời gọi): trả `true`, `run` được insert trước `steps`.
10. `saveAgentRun` khi `db.transaction` ném `new Error("password authentication failed NOI-DUNG-KHAM-ABC")`: trả `false`, không ném lỗi ra ngoài; giá trị trả về chỉ là `false` nên không chứa thông báo lỗi gốc. Thêm: `db` thiếu hàm `transaction` cũng trả `false`. Lưu ý: `run-recorder.js` không ghi log (test toàn dự án cấm `console.*` trong `lib/`), nên **không** stub `console.error`.

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt. Báo cáo cuối tiếng Việt, ngắn.
