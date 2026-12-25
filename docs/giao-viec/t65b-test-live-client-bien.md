# T65b: bổ sung test các nhánh biên của `lib/soniox/live-client.js`

## Bối cảnh
T65 đã thêm `test/soniox-live-client-helpers.test.js` và `test/soniox-live-client-session.test.js` (187 dòng, đã gần giới hạn 198). Reviewer chỉ ra các nhánh quan trọng chưa được test. Hãy ĐỌC `test/soniox-live-client-session.test.js` để dùng lại cách dựng đồ giả (`setupFakeEnv`, `setGlobal`, `tick`, khôi phục `globalThis` trong `afterEach`), rồi đọc kỹ `lib/soniox/live-client.js`.

## Cần làm (CHỈ thêm 1 tệp test mới: `test/soniox-live-client-edge.test.js`, tối đa 198 dòng; KHÔNG sửa tệp test cũ, KHÔNG sửa code trong `lib/`)
Tự viết lại phần dựng đồ giả trong tệp mới (copy gọn, không import từ tệp test khác). Các ca bắt buộc:
1. **`abort()` trước khi `getUserMedia` trả về**: dùng `getUserMedia` trả Promise chờ (tự `resolve` sau khi gọi `abort()`). Kỳ vọng: track vừa xin được `stop()` (micro không bị mở), không tạo WebSocket/MediaRecorder, không callback nào được gọi.
2. **`track.onended`** (micro bị rút/hết quyền giữa chừng) khi socket đang mở: kết thúc êm theo nhánh `handleMediaEnded` (không báo lỗi, văn bản đã nhận được giữ; đọc code để biết chính xác `onFinish`/`onTranscript` có được gọi không).
3. **`recorder.onerror`** giữa chừng: cùng hành vi như trên.
4. **`requestStop()` khi socket chưa OPEN** (còn CONNECTING): kết thúc ngay, track được dừng, socket đóng.
5. **`ws.onclose` khi đang `stopping`**: không báo lỗi `MSG_WS_INTERRUPTED`.
6. **Hết thời gian chờ kết thúc (`SONIOX_FINISH_TIMEOUT_MS`)**: dùng `mock.timers.enable({ apis: ["setTimeout"] })` của `node:test`, gọi `requestStop()` rồi `mock.timers.tick(SONIOX_FINISH_TIMEOUT_MS)`; kỳ vọng `onFinish` đúng 1 lần và socket đóng. Nhớ `mock.timers.reset()` trong `afterEach`.
7. **`new WebSocket` ném lỗi**: báo đúng thông báo trong code (đọc dòng khoảng 137), track được dừng.
8. **`abort()` khi đang có token tạm**: đọc code xem `flushPending` có gọi `onTranscript` lúc abort không; viết test khẳng định ĐÚNG hành vi hiện tại của code và ghi chú comment tiếng Việt rằng đây là hành vi có chủ ý (giữ văn bản đã nhận), không phải lỗi.
Nếu một ca cho thấy code làm điều có vẻ sai, KHÔNG sửa code: ghi vào báo cáo cuối và viết test theo hành vi hiện tại kèm comment `// LƯU Ý: ...`.

## Quy tắc
Chỉ dữ liệu giả, không mạng, không đọc `.env*`; không thêm thư viện; không commit/push/PR; comment tiếng Việt; tệp mới tối đa 198 dòng; test không treo và không phụ thuộc thứ tự.

## Nghiệm thu
`npm run lint`, `npm test` (riêng `project-layout-rules` lỗi `.git` trong worktree là bình thường), `npm run build` đạt; tệp mới đạt.
