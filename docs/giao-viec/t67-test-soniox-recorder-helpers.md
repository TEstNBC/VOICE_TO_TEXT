# T67: test cho `hooks/soniox-recorder-helpers.js` (xin khóa tạm và chốt chặn phiên ghi âm)

## Vì sao
File này chưa có test nào. Nó xin khóa tạm Soniox qua `/api/soniox-key` và có chốt chặn "không ghi nhầm văn bản sang ca khác". Đọc kỹ `hooks/soniox-recorder-helpers.js` (139 dòng) trước khi viết.

## Cần làm (CHỈ thêm 2 tệp test, KHÔNG sửa code ở `hooks/`, `lib/`)
Mỗi tệp tối đa 198 dòng, `node:test` + `node:assert/strict`, comment tiếng Việt, chỉ dữ liệu giả, không mạng.

1. `test/soniox-recorder-helpers.test.js` (phần thuần + fetch giả + hẹn giờ):
   - `requestSonioxSessionKey(caseId, signal)` với `globalThis.fetch` giả (gán bằng `Object.defineProperty`, KHÔI PHỤC trong `afterEach`): gọi `POST /api/soniox-key`, header `Content-Type: application/json`, body đúng `{"caseId": ...}` và truyền `signal`; trả `{ok:true,mode:"demo"}`; trả `{ok:true,mode:"live",temporaryApiKey}`; `mode:"live"` thiếu khóa hoặc khóa không phải chuỗi thì `ok:false` với lỗi "Phản hồi cấu hình ... không hợp lệ"; `response.ok=false` thì `ok:false` lấy `error` từ phản hồi, hoặc thông báo mặc định khi phản hồi không có JSON; `fetch` ném lỗi thì `ok:false` và `aborted` bằng `signal.aborted` (thử cả `AbortController` đã abort lẫn chưa).
   - `appendStreamedTranscript`: có/không có `baseText`.
   - `resetRecorderTimers`, `abortPendingKeyFetch` (gọi `abort()` rồi đặt `current=null`; không lỗi khi `current` rỗng), `abortActiveLiveSession` (đặt `current=null` TRƯỚC khi gọi `abort()`, để không gọi lại hai lần).
   - `startDemoTranscriptTimer`: dùng `mock.timers.enable({apis:["setInterval"]})` của `node:test` và `mock.timers.tick(DEMO_STREAM_INTERVAL_MS)` (hằng này ở `lib/soniox/demo-stream.js`); kiểm thứ tự cụm, văn bản gộp cộng dồn `\n` sau `initialText` (đã `trimEnd`), `isActive()=false` thì không gọi gì, hết cụm thì gọi `onComplete` (đọc code để biết sau bao nhiêu tick); `mock.timers.reset()` trong `afterEach`.
2. `test/soniox-recorder-guard.test.js` (chốt chặn `startGuardedLiveSession`): copy gọn cách dựng đồ giả `navigator.mediaDevices.getUserMedia`, `MediaRecorder`, `WebSocket` từ `test/soniox-live-client-session.test.js` (đọc file đó; tự viết lại trong tệp mới, không import từ test khác). Kiểm: khi `isActive()` trả `true`, bốn callback `onActive*` được gọi (open, transcript, finish, error); khi `isActive()` trả `false` (ví dụ bác sĩ đã đổi sang ca khác), KHÔNG callback nào được gọi dù phiên Live vẫn phát sự kiện; `initialText` null/undefined được đổi thành chuỗi rỗng.

## Cấm
Không sửa code ngoài 2 tệp test; không thêm thư viện; không sửa `package.json`; không đọc `.env*`; không commit, push, tạo PR. Nếu test lộ hành vi có vẻ sai: KHÔNG sửa code, viết test theo hành vi hiện tại kèm comment `// LƯU Ý:` và ghi vào báo cáo cuối.

## Nghiệm thu
`npm run lint`, `npm test` (riêng `project-layout-rules` lỗi `.git` trong worktree là bình thường), `npm run build` đạt; hai tệp mới đạt, không treo, không phụ thuộc thứ tự.
