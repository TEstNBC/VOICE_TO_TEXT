# T29 bước 4c: cập nhật và bổ sung test run-recorder (sau soát PR #39)

Đọc `AGENTS.md`, `lib/agents/run-recorder.js` và `lib/db/schema.js` (đã sửa theo soát) và `test/agent-run-recorder.test.js`.

## Hành vi đã đổi
- `caseRef` chỉ nhận dạng `CA-<1..6 chữ số>`; tên người, số điện thoại, `CA-` thiếu số đều bị từ chối.
- Ánh xạ trạng thái: kết quả `ok -> done`, `blocked -> blocked`, `timeout -> timeout`, còn lại `-> failed`. Bước: `ok`, `blocked`, `timeout` giữ nguyên, còn lại `-> failed`; agent vắng mặt là `skipped`.
- `saveAgentRun` trả `{ ok, code }` thay vì boolean: thành công `{ ok: true, code: "" }`; `db`/`rows` sai `{ ok: false, code: "INVALID_ARGS" }`; lỗi DB `{ ok: false, code }` với `code` lấy từ `err.code` nếu khớp `/^[A-Za-z0-9_]{1,10}$/` (ví dụ `23505`), ngược lại `DB_ERROR`. **Không bao giờ** chứa `err.message`.
- Schema có thêm `check` cho `status`/`step_name` và unique index `(run_id, step_name)` (`agent_step_run_step_idx`).

## Việc cần làm
1. Sửa các test cũ 3, 9, 10 trong `test/agent-run-recorder.test.js` cho đúng hành vi mới (đang lỗi). Đừng nới lỏng assert để cho qua; assert phải khớp hành vi mới (ví dụ run `timeout -> "timeout"`, bước `blocked -> "blocked"`, `saveAgentRun` trả `.ok === true`).
2. Tạo `test/agent-run-recorder-edge.test.js` (file riêng, vì file cũ đã gần 200 dòng) với các ca:
   - `caseRef` là `Nguyen-Van-A`, `0912345678`, `CA-`, `CA-1234567`, `ca-001`: ném lỗi, thông báo lỗi không chứa giá trị đã truyền. `CA-001` hợp lệ.
   - `userId` rỗng hoặc toàn khoảng trắng: ném lỗi.
   - `result` thiếu `steps`: đủ 5 dòng `skipped`.
   - `durationMs`, `attempts` là `NaN`, `Infinity`, `-5`, chuỗi: ghi `0`.
   - `startedAt` sai (chuỗi lạ): không ném lỗi, ngày hợp lệ, `totalMs >= 0`.
   - `steps` trùng `agentId`: ghi rõ hành vi hiện tại (bản cuối đè bản đầu) bằng một assert, và vẫn đúng 5 dòng.
   - Run `timeout` và bước `blocked` được giữ nguyên.
   - `saveAgentRun` với lỗi DB có `code: "23505"` trả `{ ok: false, code: "23505" }`; lỗi có `code` dài hoặc có ký tự lạ trả `DB_ERROR`; `err.message` chứa `NOI-DUNG-KHAM-ABC` không xuất hiện trong `JSON.stringify(kết quả)`.
   - Schema: dùng `getTableConfig` (từ `drizzle-orm/pg-core`) lấy ra tên các `checks` của `agentRun` (`agent_run_status_check`) và `agentStep` (`agent_step_status_check`, `agent_step_name_check`) và `indexes` có `agent_step_run_step_idx`; assert tồn tại.

Chỉ sửa/tạo các file test. Không sửa `lib/`. File dưới 200 dòng.

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt. Báo cáo cuối tiếng Việt, ngắn.
