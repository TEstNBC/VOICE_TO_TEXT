# T65: thêm test cho phiên ghi âm Soniox Live (`lib/soniox/live-client.js`)

## Vì sao
Ở T57, một bản tách file quên `import` trong `live-client.js` mà lint, build và 1488 test vẫn đạt, vì file này chưa có test trực tiếp nào. Ghi âm là chức năng cốt lõi, cần test chạy bằng đồ giả (không mạng, không micro thật).

## Cần làm (CHỈ thêm test, KHÔNG sửa code trong `lib/`)
Tạo 2 tệp test dưới 200 dòng mỗi tệp, dùng `node:test` và `node:assert/strict`:
1. `test/soniox-live-client-helpers.test.js`: kiểm `isMicSupported`, `releaseMedia`, `detachAndCloseSocket` trong `lib/soniox/live-client-helpers.js`.
   - `isMicSupported`: false khi thiếu `navigator`, thiếu `navigator.mediaDevices.getUserMedia`, hoặc thiếu `MediaRecorder`; true khi đủ.
   - `releaseMedia`: gỡ `ondataavailable`/`onerror`, gọi `stop()` khi `state !== "inactive"`, KHÔNG gọi `stop()` khi `inactive`, nuốt lỗi nếu `stop()` ném; với `stream`, gỡ `onended` và gọi `stop()` mọi track; chịu được `recorder`/`stream` là `null`.
   - `detachAndCloseSocket`: gỡ 4 handler; gọi `close()` khi `readyState` là `OPEN` hoặc `CONNECTING`, không gọi khi `CLOSING`/`CLOSED`; nuốt lỗi nếu `close()` ném.
2. `test/soniox-live-client-session.test.js`: kiểm `openSonioxLiveSession` trong `lib/soniox/live-client.js` bằng đồ giả cho `navigator.mediaDevices.getUserMedia`, `MediaRecorder` và `WebSocket` (gán qua `Object.defineProperty(globalThis, ...)` với `configurable: true`, và KHÔI PHỤC giá trị gốc trong `after()`/`afterEach()`). Đọc kỹ `live-client.js`, `constants.js`, `transcript-assembler.js` để biết thứ tự sự kiện và định dạng tin nhắn. Các ca tối thiểu:
   - Trình duyệt không hỗ trợ micro: phiên kết thúc báo đúng `MSG_NO_MIC_SUPPORT`.
   - `getUserMedia` bị từ chối: báo `MSG_MIC_DENIED`, không có track nào còn mở.
   - Luồng thường: WebSocket mở thì `onOpen` được gọi; nhận tin token cuối thì `onTranscript` nhận đúng văn bản gộp (kể cả `initialText`).
   - `requestStop()` rồi nhận tin kết thúc: `onFinish` được gọi một lần với văn bản đầy đủ; track micro được dừng; socket được đóng.
   - `abort()`: dừng track, đóng socket, và KHÔNG gọi thêm callback nào sau đó.
   - Lỗi WebSocket giữa chừng: báo `MSG_WS_INTERRUPTED` hoặc `MSG_SONIOX_ERROR` (tùy tin lỗi) và văn bản đã nhận vẫn được giữ.
   - Không có file âm thanh hay mảng chunk nào bị giữ lại (kiểm `ondataavailable` chỉ gửi chunk qua `ws.send`).
   Dùng timer giả hoặc cho `SONIOX_FINISH_TIMEOUT_MS` chạy ngắn bằng cách điều khiển đồ giả; không để test treo quá vài giây.

## Quy tắc
- Chỉ dữ liệu giả (câu nói mẫu giả, khóa tạm giả như `"khoa-tam-gia"`), không gọi mạng, không đọc `.env*`.
- Nếu test phát hiện lỗi thật trong code, KHÔNG sửa code: ghi rõ vào báo cáo cuối (tên test, hành vi sai) và để test đó đánh dấu `todo` hoặc bỏ ca đó, đừng làm hỏng bộ test.
- Không thêm thư viện, không sửa `package.json`, không sửa file ngoài hai tệp test; không commit, push, tạo PR.
- Mỗi tệp dưới 200 dòng (đếm bằng `split`, nên tối đa 198 dòng), comment tiếng Việt ở chỗ quan trọng.

## Nghiệm thu
`npm run lint`, `npm test` (riêng `project-layout-rules` lỗi `.git` trong worktree là bình thường), `npm run build` đạt; hai tệp test mới đạt và không phụ thuộc thứ tự chạy.
