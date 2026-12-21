# T29 bước 5b: route /api/agent-runs và dịch vụ chạy chuỗi agent

Đọc `AGENTS.md`, `docs/02-ky-thuat/2026-12-21-buoc-5-noi-giao-dien-chuoi-agent.md`, `app/api/gop-ho-so/route.js`, `lib/merge/merge-service.js` (làm mẫu: auth, kiểm quyền ca, hậu kiểm, lắp ráp), `lib/merge/request-validator.js`, `lib/agents/contracts.js`, `lib/agents/orchestrator.js`, `lib/agents/run-recorder.js`, `lib/agents/agent-a1-claude.js`, `agent-a4-claude.js`, `agent-a5-safety.js`, `lib/db/index.js`.

## Mục tiêu
Cho bác sĩ gọi chuỗi agent A1 -> (A2, A3) -> A4 -> A5 qua `POST /api/agent-runs`, nhận về **cùng hình dạng** với `/api/gop-ho-so` để giao diện và Tờ mẫu Word dùng lại được.

## Phạm vi (tạo 3 file mới + sửa `.env.example`)
1. **`lib/agents/agent-set.js`:** `createAgentSet({ payload, env, fetchImpl })` trả `{ A1, A2, A3, A4, A5 }`. A1, A4, A5 là agent Claude thật (`createA1Claude`, `createA4Claude`, `createA5Safety`). **A2 và A3 là bộ chuyển tiếp** (giai đoạn 1): A2 trả `{ labItems }` lấy từ `payload.computedLabs` (đúng hình dạng đầu ra trong `AGENT_CONTRACTS.A2`), A3 trả `{ handwritingText: payload.handwritingText, uncertainCount: 0 }`. Cả hai không gọi mạng.
2. **`lib/agents/agent-run-service.js`:** `runAgentChainForUser({ user, body, env, fetchImpl, runChain, recordRun, now })` trả `{ status, body }`; `runChain` mặc định `runAgentChain`, `recordRun` mặc định không làm gì (route sẽ tiêm bản thật), `now` mặc định `Date.now` (để test). Thứ tự bắt buộc:
   1. Cờ: nếu `env.AGENT_CHAIN_ENABLED` (đã `trim().toLowerCase()`) khác `"true"` thì trả `404` với `{ error: "Không tìm thấy." }`. **Đây là bước đầu tiên**, trước cả xác thực.
   2. `checkOcrDoctorAuth(user, "chạy chuỗi agent")`, lấy `caseId`, `getCaseForUser(user, caseId)` (kiểm quyền qua hàm dùng chung), `normalizeMergeSourcesPayload(body)` — giống `merge-service.js`.
   3. `doctorNote` khác rỗng -> `400` "Chuỗi agent thử nghiệm chưa hỗ trợ ghi chú bác sĩ. Hãy dùng nút Gộp thường." Không có lời trao đổi lẫn chữ viết tay -> `400` "Chuỗi agent cần có lời trao đổi hoặc ghi chú viết tay."
   4. `DEMO_MODE === "true"` -> `400` "Chuỗi agent chỉ chạy ở chế độ Live (DEMO_MODE=false)." (không dùng dữ liệu giả của mock). Thiếu `ANTHROPIC_API_KEY` -> `503` "Chưa cấu hình khóa dịch vụ cho chuỗi agent." (không nêu tên biến).
   5. Chạy `runChain({ caseCode: caseId, input: { speechText, labText: "", imageRef: "" }, agents: createAgentSet(...) })`. `caseId` phải đạt mẫu `CA-<số>` của recorder; nếu không thì `400` "Mã ca khám không hợp lệ."
   6. Kết quả: `ok` -> đưa `result.draft` qua `sanitizeAndValidateMergedBullets({ aiText: draft, activeSources, computedLabs, rawCombinedInput: speech + handwriting, doctorNote: "" })`; nếu `textBulletCount === 0` hoặc `bulletCount === 0` trả `422` với cùng câu lỗi như `merge-service.js`; ngược lại `composeVietYDraft(...)` và trả `200` `{ mode: "live", provider: "agent-chain", draft, bulletCount, sourcesUsed, durationMs, agentRun }`. `blocked` -> `422` "Bản nháp bị chặn bởi bước soát an toàn." ; `timeout` -> `504` "Chuỗi agent quá thời gian chờ."; `error` -> `502` "Chuỗi agent gặp lỗi tạm thời." Mọi nhánh sau bước chạy đều kèm `agentRun`.
   7. `agentRun` chỉ gồm `{ status, degraded, steps: [{ agentId, status, durationMs, attempts, error? }] }` (sao chép đúng các trường này; `error` chỉ nhận chuỗi khớp `/^[A-Za-z0-9_.-]{1,60}$/`). **Không** đưa văn bản khám hay nội dung lỗi nhà cung cấp vào phản hồi.
   8. Ghi metadata: gọi `recordRun({ userId: user.id, caseRef: caseId, result, startedAt, finishedAt })` trong `try/catch` bọc kín, **lỗi nào cũng nuốt**; không để lỗi ghi làm hỏng phản hồi. Chỉ ghi khi đã chạy chuỗi (không ghi cho nhánh bị từ chối trước đó).
3. **`app/api/agent-runs/route.js`:** làm giống `app/api/gop-ho-so/route.js` (`validateMergeRequestHeaders`, `getSessionUser`, `readBoundedJsonBody`, `Cache-Control: no-store`), **nhưng cờ `AGENT_CHAIN_ENABLED` phải được kiểm tra đầu tiên**, trước cả header/CSRF, để route "không tồn tại" khi tắt. Tiêm `recordRun` thật: dùng `buildAgentRunRows` và `saveAgentRun(db, rows)` với `db` từ `lib/db/index.js` (chỉ import ở route, **không** import trong `agent-run-service.js` hay `agent-set.js` để test không mở DB). `export const runtime = "nodejs"` nếu `gop-ho-so` có dùng; cứ theo mẫu của `gop-ho-so`.
4. **`.env.example`:** thêm dòng `AGENT_CHAIN_ENABLED=false` kèm một dòng comment tiếng Việt (bật chuỗi agent thử nghiệm; mặc định tắt).

Không sửa `orchestrator.js`, `contracts.js`, `lib/merge/`, `components/`, `hooks/`. Không thêm thư viện. Không `console.*` trong `lib/` và `app/`. Mỗi file dưới 200 dòng, comment tiếng Việt chỗ quan trọng. Không ghi đĩa, không lưu ảnh/âm thanh/nội dung khám.

## Nghiệm thu
`npm run lint`, `npm test` (không được làm hỏng test hiện có) và `npm run build` đạt. Báo cáo cuối tiếng Việt, ngắn: file đã tạo, kết quả lint/test/build, điều chưa kiểm chứng.
