# T29 bước 6 (test bổ sung sau soát): bước mồ côi, route 503, panel

Đọc `AGENTS.md`, `lib/admin/agent-monitor.js` (lọc bước theo `validRunIds`), `app/api/admin/agent-monitor/route.js` (try/catch trả 503), `components/admin/agent-monitor-panel.js` (AbortController, chú thích 200 lần chạy, Thử lại bị khóa khi đang tải), và `test/agent-monitor.test.js`, `test/agent-monitor-edge.test.js` để theo cùng phong cách. Chỉ tạo `test/agent-monitor-review.test.js` (dưới 200 dòng, không sửa code nguồn hay hai file test cũ). Dữ liệu giả, không DB.

## Ca test
1. `summarizeAgentMonitor`: bước có `runId` không thuộc run nào trong `runs` KHÔNG được tính vào `perAgent` (mọi bộ đếm của agent đó bằng 0).
2. `summarizeAgentMonitor`: bước thuộc run có `status` lạ (ví dụ "weird") bị bỏ khỏi `perAgent`; bước thuộc run hợp lệ vẫn được tính.
3. `summarizeAgentMonitor`: bước thiếu `runId` hoặc `runId` là số/null không ném lỗi và không được tính.
4. Route: dùng import động có mock không khả thi thì kiểm tĩnh `app/api/admin/agent-monitor/route.js` (bỏ comment): có `try {` bao cả `getSessionUser` và `getAgentMonitorForUser`, có `catch`, có `status: 503`, câu cố định "Không thể tải dữ liệu giám sát chuỗi agent.", và `Cache-Control` `no-store` xuất hiện ở cả nhánh try lẫn catch (ít nhất 2 lần).
5. Tĩnh panel (bỏ comment): có `new AbortController()`, `signal: controller.signal`, `controller.abort()` trong cleanup; có chuỗi "tối đa 200 lần chạy gần nhất"; nút "Thử lại" có `disabled={loading}`; khi `!res.ok` có `setData(null)`; chỉ dùng `payload.error` khi status thuộc `[401, 403, 503]`.
6. Panel vẫn dưới 200 dòng.

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt. Báo cáo cuối tiếng Việt, ngắn.
