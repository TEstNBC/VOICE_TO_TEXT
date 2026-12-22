# T29 bước 4a: bảng agent_run, agent_step và bộ ghi metadata

Đọc `AGENTS.md`, `lib/db/schema.js`, `lib/admin/audit-persist.js` (mẫu ghi DB, nuốt lỗi), `lib/handwriting-notes/notes-queries.js` và mục ERD trong `docs/02-ky-thuat/2026-12-21-he-thong-agent-nhieu-model.md`.

## Luật cứng (tháng đầu chưa lưu ca khám)
Hai bảng chỉ lưu **metadata vận hành**: mã trạng thái, thời gian, số lần thử, mã lỗi ngắn. **Cấm** mọi cột chứa văn bản khám, bản nháp, lời khám, chữ viết tay, tên bệnh nhân hay thông báo lỗi tự do. Không thêm bảng nào khác (không `model_profile`, `prompt_version`, `review_decision` ở bước này).

## Phạm vi (sửa/tạo đúng các file này)
1. `lib/db/schema.js` (hiện 91 dòng, thêm 2 bảng, vẫn dưới 200 dòng; cập nhật comment đầu file):
   - `agent_run`: `id` text PK; `userId` text NOT NULL FK `user.id` onDelete cascade; `caseRef` text NOT NULL (mã ca giả như CA-001); `status` text NOT NULL (`done | failed | blocked`); `degraded` boolean NOT NULL default false; `totalMs` integer NOT NULL default 0; `errorCode` text NOT NULL default ""; `startedAt` timestamp NOT NULL; `finishedAt` timestamp NOT NULL. Index trên (`userId`, `startedAt`).
   - `agent_step`: `id` text PK; `runId` text NOT NULL FK `agent_run.id` onDelete cascade; `stepName` text NOT NULL (`A1..A5`); `status` text NOT NULL (`ok | failed | skipped`); `modelId` text NOT NULL default ""; `promptVersion` text NOT NULL default ""; `attempts` integer NOT NULL default 0; `durationMs` integer NOT NULL default 0; `inputTokens` integer NOT NULL default 0; `outputTokens` integer NOT NULL default 0; `errorCode` text NOT NULL default "". Index trên `runId`.
2. `lib/agents/run-recorder.js` (mới), hai hàm:
   - `buildAgentRunRows({ userId, caseRef, result, startedAt, finishedAt, createId })`: **hàm thuần**, trả `{ run, steps }`. `result` có dạng `{ status, degraded?, steps: [{ agentId, status, durationMs, attempts, error? }] }`. Chỉ được sao chép **đúng** các trường trong danh sách trắng, bỏ mọi trường khác (kể cả `draft`, `text`, `output`). Ánh xạ: kết quả `ok -> done`, `blocked -> blocked`, còn lại (`error`, `timeout`) `-> failed`; bước `ok -> ok`, mọi trạng thái khác -> `failed`; agent không có trong `steps` thì thêm dòng `skipped`. `errorCode` của bước chỉ nhận nếu khớp `/^[A-Za-z0-9_.-]{1,60}$/`, ngược lại ghi `INVALID_ERROR`. `caseRef` phải khớp `/^[A-Za-z0-9_-]{1,64}$/`, sai thì ném lỗi (không in giá trị). `createId` mặc định `crypto.randomUUID`.
   - `saveAgentRun(db, rows)`: ghi `run` rồi `steps` trong một transaction (`db.transaction`). **Nuốt lỗi**: lỗi DB thì trả `false`, không ghi log (test toàn dự án cấm `console.*` trong `lib/`), không kèm thông báo lỗi Postgres hay dữ liệu; thành công trả `true`. Nhận `db` làm tham số để test không cần DB thật.
3. `drizzle/README.md`: sửa 1 câu liệt kê bảng, thêm `agent_run` và `agent_step` (chỉ metadata vận hành).

Không sửa file khác. Không import `lib/db/index.js` trong `run-recorder.js` (để test không mở DB). Không thêm thư viện. Mỗi file dưới 200 dòng, comment tiếng Việt chỗ quan trọng.

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt. Không chạy `db:push` (người dùng tự chạy). Báo cáo cuối tiếng Việt, ngắn.
