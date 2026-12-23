# T29 bước 6: giám sát chuỗi agent cho admin (tab mới trong /admin)

Đọc `AGENTS.md`, `lib/db/schema.js` (bảng `agentRun`, `agentStep`), `lib/agents/run-recorder.js`, `lib/admin/admin-service.js` (mẫu `callQueryDep`, `guardAdminAccess`), `lib/admin/request-validator.js` (`checkAdminAuth`), `lib/admin/audit-queries.js`, `app/api/admin/overview/route.js`, `components/admin/access-log-panel.js`, `components/admin/admin-shell.js`, `components/admin/admin-workspace.js`.

## Mục tiêu
Admin xem được sức khỏe chuỗi agent: tỉ lệ lỗi, thời lượng, số lần thử lại theo từng agent A1..A5 và 20 lần chạy gần nhất. **Chỉ metadata vận hành**: tuyệt đối không hiển thị `userId`, email bác sĩ, nội dung khám, hay chuỗi lỗi tự do. Token: bảng có cột `inputTokens/outputTokens` nhưng hiện chưa có nơi ghi nên luôn bằng 0 — **không hiển thị token** ở bước này (ghi chú một dòng trong panel: "Token chưa được ghi nhận").

## Việc cần làm
1. **`lib/admin/agent-monitor.js` (hàm thuần, không import DB):** `summarizeAgentMonitor({ runs, steps })` trả
   `{ totals: { runs, done, failed, blocked, timeout, degraded, avgTotalMs }, perAgent: [{ agentId, label, runs, ok, failed, blocked, timeout, skipped, errorRatePercent, avgMs, maxMs, retries }], recent: [{ id, caseRef, status, degraded, totalMs, errorCode, startedAt }] }`.
   - `perAgent` luôn đủ 5 dòng A1..A5 theo thứ tự (nhãn tiếng Việt như `lib/agents/agent-run-view.js`: A1 "Làm sạch lời khám", A2 "Đọc phiếu xét nghiệm", A3 "Đọc chữ viết tay", A4 "Gộp bản nháp", A5 "Soát an toàn"); agent chưa có dữ liệu thì toàn 0.
   - `errorRatePercent` = (failed + timeout) / (số lần không `skipped`) × 100, làm tròn 1 chữ số, 0 nếu mẫu số 0. `retries` = tổng `max(attempts - 1, 0)`. `avgMs` làm tròn số nguyên trên các lần không `skipped`.
   - `recent`: tối đa 20 lần chạy mới nhất; chỉ giữ các trường trên; `caseRef` phải khớp `/^CA-\d{1,6}$/` còn không thì `"-"`; `errorCode` phải khớp `/^[A-Za-z0-9_.-]{1,60}$/` còn không thì `""`; `startedAt` về chuỗi ISO (hoặc `null`). Trạng thái lạ → bỏ qua dòng khỏi các bộ đếm, không ném lỗi. Dữ liệu null/sai kiểu không được làm hàm ném lỗi.
2. **`lib/admin/agent-monitor-queries.js` (Drizzle):** `queryAgentMonitorRows()` lấy 200 lần chạy mới nhất (`orderBy desc startedAt`, chỉ chọn cột tường minh: `id, caseRef, status, degraded, totalMs, errorCode, startedAt`), rồi các `agentStep` thuộc những `runId` đó (cột: `runId, stepName, status, attempts, durationMs`) bằng `inArray`; trả `{ runs, steps }`. Không chọn `userId`.
3. **`lib/admin/agent-monitor-service.js`:** `getAgentMonitorForUser({ actor, deps })`: gọi `checkAdminAuth(actor)` TRƯỚC mọi truy vấn (trả `{status, body:{error}}` 401/403 như `admin-service.js`; có thể tái dùng `guardAdminAccess` nếu được export, nếu không thì tự viết ngắn gọn, không sửa hành vi cũ); `deps.queryAgentMonitorRows` có thể giả trong test, mặc định `import("./agent-monitor-queries.js")` lười; lỗi DB → 503 với câu cố định "Không thể tải dữ liệu giám sát chuỗi agent."; thành công → `{status:200, body: summarizeAgentMonitor(rows)}`.
4. **`app/api/admin/agent-monitor/route.js`:** `GET`, cùng mẫu với `app/api/admin/overview/route.js` (`getSessionUser`, `Cache-Control: no-store`).
5. **`components/admin/agent-monitor-panel.js` ("use client"):** tự `fetch("/api/admin/agent-monitor", {cache:"no-store"})` khi mở tab và có nút "Làm mới"; hiển thị: 4 thẻ tổng (số lần chạy, thành công, lỗi/chặn/quá giờ, thời gian TB), bảng 5 agent (lỗi %, TB ms, tối đa, thử lại), danh sách 20 lần chạy gần nhất (mã ca, chip trạng thái, `degraded`, thời lượng giây, mã lỗi). Có trạng thái đang tải, rỗng ("Chưa có lần chạy nào") và lỗi (hiện câu `error` của API). Dùng đúng token Tailwind sẵn có (`border-line`, `bg-paper`, `text-muted`, `bg-ok-soft text-ok-ink`, `border-alert-line bg-alert-soft text-alert-ink`...), `min-w-0`, `flex-wrap`, `break-words`, chữ tối thiểu 11px, dùng được ở 360px (bảng thành danh sách thẻ hoặc `overflow-x-auto` bên trong khung). Không `console.*`, không `process.env`.
6. **Nối tab:** thêm mục `{ id: "agents", icon: "◈", label: "Giám sát agent" }` vào `NAV_ITEMS` ở `admin-shell.js`, và render `<AgentMonitorPanel />` khi `activeTab === "agents"` ở `admin-workspace.js`. Mỗi file phải còn dưới 200 dòng; không đổi hành vi các tab cũ.
7. Cập nhật `drizzle/README.md`? Không cần. Không thêm thư viện. Không sửa bảng DB.

Mỗi file mới dưới 200 dòng, comment tiếng Việt chỗ quan trọng. Không sửa `lib/agents/`, `lib/db/schema.js`.

## Nghiệm thu
`npm run lint`, `npm test` (không làm hỏng test hiện có, đặc biệt test quét toàn dự án) và `npm run build` đạt (route `/api/admin/agent-monitor` được nhận diện). Báo cáo cuối tiếng Việt, ngắn: file đã sửa/tạo, kết quả lint/test/build, điều chưa kiểm chứng.
