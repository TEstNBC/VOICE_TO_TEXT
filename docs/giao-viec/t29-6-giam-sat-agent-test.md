# T29 bước 6 (test): giám sát chuỗi agent cho admin

Đọc `AGENTS.md`, `lib/admin/agent-monitor.js`, `agent-monitor-queries.js`, `agent-monitor-service.js`, `app/api/admin/agent-monitor/route.js`, `components/admin/agent-monitor-panel.js`, `admin-shell.js`, `admin-workspace.js`, và các test admin hiện có (tìm `test/*admin*.test.js`) để theo cùng cách giả `deps`. Chỉ tạo file trong `test/` (mỗi file **dưới 200 dòng**, tách `test/agent-monitor-edge.test.js` nếu cần). Không sửa code nguồn, không DB thật, dữ liệu giả.

Lưu ý: `test/agent-monitor.test.js` (Neon đã viết, 6 ca) đã phủ ca 1, 2 (một phần), 5 và kiểm dưới 200 dòng. **Không sửa file đó**; chỉ tạo `test/agent-monitor-edge.test.js` cho các ca CHƯA phủ: 3 (caseRef/errorCode lạ, startedAt ISO, không lọt userId/email), 4, 6, 7, 8, 9 và biên của ca 2 (agent toàn skipped, attempts 0/âm/NaN, durationMs âm).

## Ca test
1. `summarizeAgentMonitor` rỗng/null/sai kiểu: không ném lỗi, `perAgent` đủ 5 dòng A1..A5 đúng thứ tự và nhãn, mọi số bằng 0, `recent` rỗng.
2. Tính toán: dựng vài run + step giả (ok, failed, timeout, blocked, skipped, attempts 2-3) → kiểm `errorRatePercent` (failed + timeout trên số lần không skipped, làm tròn 1 chữ số), `avgMs`, `maxMs`, `retries`, `totals` đúng.
3. `recent` tối đa 20 dòng, mới nhất trước; `caseRef` lạ → `"-"`; `errorCode` chứa khoảng trắng/câu tiếng Việt → `""`; `startedAt` về ISO; không có `userId`/`email` nào trong kết quả (stringify rồi kiểm không chứa các giá trị đó dù dữ liệu vào có chèn).
4. Trạng thái lạ trong step/run bị bỏ qua khỏi bộ đếm, không ném lỗi.
5. Service: actor `null` → 401, actor bác sĩ → 403, và `deps.queryAgentMonitorRows` KHÔNG được gọi trong cả hai trường hợp; admin → 200 với đúng tóm tắt; `deps` ném lỗi → 503 với câu cố định "Không thể tải dữ liệu giám sát chuỗi agent." và thông báo lỗi gốc không lọt ra.
6. Tĩnh `agent-monitor-queries.js`: không chọn `userId`, có `limit` 200, dùng `inArray`.
7. Tĩnh route: dùng `getSessionUser`, trả `Cache-Control: no-store`, nằm ở `app/api/admin/agent-monitor/route.js`.
8. Tĩnh `agent-monitor-panel.js`: có `min-w-0`, `break-words`, không `console.`, không `process.env`, không `dangerouslySetInnerHTML`, có câu "Token chưa được ghi nhận", không hiển thị `userId`.
9. Tĩnh `admin-shell.js` có mục `agents`/"Giám sát agent" và `admin-workspace.js` render `AgentMonitorPanel` khi `activeTab === "agents"`; các tab cũ `accounts`, `permissions`, `logs` vẫn còn; mỗi file mới/sửa dưới 200 dòng.

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt. Báo cáo cuối tiếng Việt, ngắn.
