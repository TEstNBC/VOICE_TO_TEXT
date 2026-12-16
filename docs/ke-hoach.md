# Kế hoạch T3: Ghi âm & nhận dạng giọng nói Soniox stt-rt-v6 (đã duyệt 16/12/2026)

## Ràng buộc bắt buộc
- **LƯU Ý BẮT BUỘC KHI CHẠY QUA CLI (`-p`)**: Tự đọc các file dự án cần thiết (`AGENTS.md`, `components/doctor/doctor-workspace.js`, `components/doctor/speech-source.js`, `lib/doctor-workspace-helpers.js`, `lib/cases.js`, `lib/permissions.js`, `lib/session.js`, `.env.example`, `README.md`) và tạo/sửa file **trực tiếp**. **TUYỆT ĐỐI KHÔNG gọi `invoke_subagent` hay `run_workflow`**, KHÔNG đọc `.env`, KHÔNG chạy lệnh terminal.
- JavaScript thuần (không TypeScript). KHÔNG cài thêm bất kỳ thư viện `npm` nào. Không tạo `tailwind.config.js`. Chỉ dùng token màu trong `@theme` của `app/globals.css`.
- Đóng gói gọn theo từng thư mục trách nhiệm đơn nhất; mỗi file dưới ~200 dòng; có chú thích tiếng Việt vừa đủ ở đầu file (1–3 dòng nêu vai trò file + props/tham số) và đầu mỗi hàm (1 dòng).
- Bảo mật bắt buộc:
  - `SONIOX_API_KEY` chỉ nằm ở server (`.env`), không có tiền tố `NEXT_PUBLIC_`, tuyệt đối không trả key gốc về trình duyệt và không lộ trong thông báo lỗi.
  - Không lưu file âm thanh, không gom mảng chunk `Blob` để tải/lưu, không gửi âm thanh về server Next.js.
  - Tuyệt đối không `console.log` / `console.error` nội dung lời nói khám bệnh hay giá trị key/token ở cả server lẫn client.

## Cấu trúc thư mục đóng gói & Chi tiết triển khai

### 1. `lib/soniox/constants.js` (tạo mới)
- `SONIOX_TEMP_KEY_URL = "https://api.soniox.com/v1/auth/temporary-api-key"`
- `SONIOX_WS_URL = "wss://stt-rt.soniox.com/transcribe-websocket"`
- `SONIOX_WS_SUBPROTOCOL = "soniox-api-key"`
- `SONIOX_TEMP_KEY_TTL_SECONDS = 60`
- `SONIOX_RECORDER_TIMESLICE_MS = 250`
- `SONIOX_FINISH_TIMEOUT_MS = 2000`
- Hàm `buildSonioxStartConfig()`: trả `{ model: "stt-rt-v6", audio_format: "auto", language_hints: ["vi", "en"], enable_speaker_diarization: true }`.

### 2. `lib/soniox/key-service.js` (tạo mới — thuần JS để unit test độc lập)
- Xuất hàm `async function issueSonioxKey({ user, caseId, env = process.env, fetchImpl = fetch })` trả `{ status, body }`:
  - Chưa đăng nhập (`!user || typeof user.id !== "string" || !user.id.trim()`) → `{ status: 401, body: { error: "Chưa đăng nhập." } }`.
  - Nếu `caseId !== undefined && caseId !== null`:
    - Nếu `typeof caseId !== "string" || !caseId.trim()` → `{ status: 400, body: { error: "Mã ca khám không hợp lệ." } }`.
    - Gọi `getCaseForUser(user, caseId.trim())` từ `@/lib/cases` (bên trong đã kiểm quyền qua hàm dùng chung `canViewCase`): nếu `caseCheck.status !== 200` thì trả nguyên `{ status: caseCheck.status, body: caseCheck.body }` (`403` cho `admin` hoặc bác sĩ khác, `404` nếu ca không tồn tại).
  - Nếu không truyền `caseId`: vẫn bắt buộc `user.role === "doctor"`, nếu không phải `"doctor"` (ví dụ `"admin"`) → `{ status: 403, body: { error: "Tài khoản này không có quyền ghi âm khám bệnh." } }`.
  - Chế độ Demo: nếu `String(env.DEMO_MODE ?? "").toLowerCase() === "true"` → trả ngay `{ status: 200, body: { mode: "demo" } }` (không gọi API ngoài, không trả bất kỳ key nào).
  - Nếu `DEMO_MODE` không bật mà `!env.SONIOX_API_KEY || !String(env.SONIOX_API_KEY).trim()` → trả `{ status: 503, body: { error: "Chưa cấu hình dịch vụ nhận dạng giọng nói trên máy chủ." } }`.
  - Khi Live: gọi `fetchImpl(SONIOX_TEMP_KEY_URL, { method: "POST", headers: { Authorization: "Bearer " + env.SONIOX_API_KEY.trim(), "Content-Type": "application/json" }, body: JSON.stringify({ usage_type: "transcribe_websocket", expires_in_seconds: SONIOX_TEMP_KEY_TTL_SECONDS }), signal: AbortSignal.timeout(8000) })`.
    - Nếu response `!ok` hoặc JSON trả về không có chuỗi `api_key` hợp lệ → trả `{ status: 502, body: { error: "Không xin được khóa kết nối tạm thời tới dịch vụ giọng nói." } }` (bắt cả `try/catch` lỗi mạng/timeout, tuyệt đối không đính kèm key gốc vào thông báo lỗi).
    - Nếu thành công → trả `{ status: 200, body: { mode: "live", temporaryApiKey: data.api_key, expiresAt: data.expires_at ?? null } }`.

### 3. `lib/soniox/transcript-assembler.js` (tạo mới — thuần JS để unit test)
- Xuất hàm tạo bộ ghép `createTranscriptAssembler(initialBaseText = "")`:
  - Giữ `baseText` (văn bản đã có sẵn trong ô trước phiên ghi này), danh sách/chuỗi các đoạn đã chốt (`is_final: true`), `lastFinalSpeaker`, và các token tạm thời hiện tại (`is_final: false`).
  - `ingestResponse(payload)`: nhận object JSON từ Soniox (`payload?.tokens` là mảng `{ text, is_final, speaker }`):
    - Bỏ qua an toàn nếu `payload` không hợp lệ hoặc `tokens` không phải mảng; bỏ qua các token đặc biệt rỗng hoặc chỉ chứa thẻ điều khiển `<end>`/`<fin>` nếu có.
    - Với các token `is_final: true`: nối cộng dồn vào phần đã chốt; khi `speaker` có giá trị và thay đổi so với speaker trước đó, tự xuống dòng (nếu đã có chữ) và thêm tiền tố `[Người nói ${speaker}]: `.
    - Với các token `is_final: false`: thay thế bộ đệm tạm thời hiện tại (cũng hiển thị nhãn `[Người nói ${speaker}]: ` nếu người nói của cụm tạm khác với `lastFinalSpeaker`) để chữ đang nói hiện mượt theo thời gian thực mà không bị nhân đôi.
    - Trả về chuỗi tổng hợp hiện tại (`baseText` + phần phiên mới, cách nhau bằng `\n` nếu cả hai đều có nội dung).
  - `flushPendingAsFinal()`: chuyển toàn bộ cụm tạm thời đang có thành đã chốt (dùng khi rớt mạng đột ngột hoặc timeout khi dừng để **không bao giờ mất câu đang nói dở**), trả về chuỗi tổng hợp.
  - `getText()`: trả về chuỗi tổng hợp hiện tại.

### 4. `lib/soniox/demo-stream.js` (tạo mới — thuần JS để unit test)
- Xuất hàm `splitDemoSpeechChunks(sampleSpeech, wordsPerChunk = 4)`: tách văn bản mẫu thành mảng các cụm 3–5 từ tự nhiên (trả mảng mặc định ngắn gọn tiếng Việt nếu `sampleSpeech` trống).
- Hằng số `DEMO_STREAM_INTERVAL_MS = 380` và ghi chú cuối phiên demo (hoặc chỉ ghép sạch văn bản mẫu đúng câu chữ để khi bác sĩ gộp bản nháp không bị lẫn dòng rác; trạng thái `"Chế độ Demo"` đã hiển thị rõ trên badge của khối `01`).

### 5. `app/api/soniox-key/route.js` (tạo mới)
- `export async function POST(request)`:
  - Đọc `user = await getSessionUser(request.headers)`.
  - Đọc JSON body an toàn (`try { body = await request.json(); } catch { body = {}; }`), lấy `caseId = body?.caseId`.
  - Gọi `issueSonioxKey({ user, caseId })` và trả `NextResponse.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store" } })`.

### 6. `hooks/use-soniox-recorder.js` (tạo mới — `"use client"`)
- Hook `export function useSonioxRecorder({ caseId, sampleSpeech, getCurrentText, onTranscriptChange, onStatusLabelChange, onNotify })`:
  - State trả về: `{ phase, mode, recordingSeconds, errorMessage, isBusy, isRecording, startRecording, stopRecording, abortRecording }` trong đó:
    - `phase`: `"idle"` | `"connecting"` | `"recording"` | `"stopping"`
    - `mode`: `null` | `"demo"` | `"live"`
  - Gắn `sessionIdRef` tăng dần + lưu `targetCaseId` của phiên ghi tại thời điểm bấm Bắt đầu. Mọi callback (`onTranscriptChange`, `ws.onmessage`, timer demo) kiểm tra `sessionIdRef.current === mySessionId` và truyền đúng `targetCaseId` để **tuyệt đối không bao giờ ghi nhầm chữ của ca A sang ca B**.
  - `useEffect` theo dõi `caseId` và unmount: khi `caseId` đổi hoặc component unmount mà đang kết nối/đang ghi/đang dừng → gọi hàm dọn tức thì (dừng `MediaRecorder`, `stream.getTracks().forEach(t => t.stop())`, đóng `WebSocket`, xóa mọi `setInterval`/`setTimeout`, chốt chữ đã nhận của ca cũ nếu có, reset `phase = "idle"`, `recordingSeconds = 0`, `errorMessage = ""`).
  - Quy trình `startRecording()`:
    - Chặn bấm đúp nếu `phase !== "idle"`. Xóa `errorMessage`, đặt `phase = "connecting"`.
    - Gọi `POST /api/soniox-key` với `{ caseId }`. Nếu `!res.ok`, đọc thông báo lỗi tiếng Việt từ `data?.error`, đặt `errorMessage`, đưa `phase = "idle"`.
    - Nếu `data.mode === "demo"`:
      - Đặt `mode = "demo"`, `phase = "recording"`, khởi tạo đồng hồ đếm giây + bộ phát từng cụm từ từ `splitDemoSpeechChunks(sampleSpeech)` nối tiếp vào `getCurrentText()` (cách `\n` nếu ô đã có chữ sẵn). Khi phát hết cụm thì tự dừng êm và báo toast `"Đã hoàn tất ghi âm mô phỏng (Chế độ Demo)."`.
    - Nếu `data.mode === "live"` và có `data.temporaryApiKey`:
      - Đặt `mode = "live"`. Kiểm tra `navigator?.mediaDevices?.getUserMedia` và `typeof MediaRecorder !== "undefined"`; nếu thiếu (ví dụ mở HTTP không phải HTTPS trên điện thoại), đặt `errorMessage = "Trình duyệt không mở được micro (cần cấp quyền micro và kết nối HTTPS)."` và đưa `phase = "idle"`.
      - Xin micro `await navigator.mediaDevices.getUserMedia({ audio: true })`. Nếu bị từ chối/lỗi (`NotAllowedError`...), hiển thị `"Chưa được cấp quyền micro. Bác sĩ có thể cấp quyền hoặc nhập tay bên dưới."`, đưa `phase = "idle"`, không mở WebSocket.
      - Khởi tạo `assembler = createTranscriptAssembler(getCurrentText())`.
      - Mở `ws = new WebSocket(SONIOX_WS_URL, [SONIOX_WS_SUBPROTOCOL, data.temporaryApiKey])`.
      - `ws.onopen`: gửi `JSON.stringify(buildSonioxStartConfig())`, khởi tạo `recorder = new MediaRecorder(stream)`, trong `recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0 && ws.readyState === WebSocket.OPEN) ws.send(e.data); }` (tuyệt đối không push vào mảng lưu trữ), `recorder.start(SONIOX_RECORDER_TIMESLICE_MS)`, bật đồng hồ đếm giây, đặt `phase = "recording"`.
      - `ws.onmessage`: parse JSON an toàn; nếu `payload.error_code` hoặc `payload.error_message` thì chốt chữ `assembler.flushPendingAsFinal()`, tắt mic + socket, báo lỗi tiếng Việt gọn; ngược lại cập nhật `onTranscriptChange(targetCaseId, assembler.ingestResponse(payload))`; nếu `payload.finished === true` thì hoàn tất đóng socket và đưa `phase = "idle"`.
      - `ws.onerror` / `ws.onclose` bất thường khi đang `connecting`/`recording`: tắt ngay mic + `MediaRecorder`, gọi `onTranscriptChange(targetCaseId, assembler.flushPendingAsFinal())` để **giữ nguyên 100% chữ đã nhận trên màn hình**, đặt `errorMessage = "Kết nối nhận dạng giọng nói bị gián đoạn. Văn bản đã nhận vẫn được giữ nguyên."`, đưa `phase = "idle"`.
  - Quy trình `stopRecording()`:
    - Nếu đang `"demo"`: xóa timer demo + timer giây, giữ nguyên phần chữ đã chạy ra trên màn hình, đặt `phase = "idle"`, cập nhật nhãn trạng thái `"Đã dừng (Demo)"`.
    - Nếu đang `"live"`: dừng ngay `MediaRecorder` và tắt toàn bộ track micro (`stream.getTracks().forEach(t => t.stop())`), xóa timer đếm giây, đặt `phase = "stopping"`. Nếu `ws.readyState === WebSocket.OPEN` thì gửi khung text rỗng `ws.send("")` báo kết thúc luồng âm thanh và đặt timeout an toàn `SONIOX_FINISH_TIMEOUT_MS` (`2000ms`): khi nhận `payload.finished === true` hoặc hết `2000ms` thì `flushPendingAsFinal()`, đóng `ws.close()` và đưa `phase = "idle"`.

### 7. Cập nhật `components/doctor/speech-source.js` và `components/doctor/doctor-workspace.js`
- `components/doctor/doctor-workspace.js`:
  - Xóa `useEffect` đếm 5 giây mô phỏng cũ; tích hợp `useSonioxRecorder` gọn gàng (giữ file dưới ~240 dòng).
  - Vẫn giữ nút `"Điền mẫu"` nạp nhanh `sampleSources.speech` (khi đang không ghi âm).
- `components/doctor/speech-source.js`:
  - Hiển thị badge nhỏ rõ ràng `"Chế độ Demo"` (`bg-brand-soft text-brand-ink border border-brand-soft-line`) hoặc `"Soniox Live"` (`bg-ok-soft text-ok-ink`) khi đã xác định `mode` (hoặc chú thích sẵn sàng nối Soniox / Demo).
  - Nút ghi âm phản ánh đúng `phase`: `"Đang kết nối..."` (disabled), `"■ Dừng"` (màu `bg-danger text-paper` khi `phase === "recording"`), `"Đang chốt chữ..."` (disabled khi `phase === "stopping"`), `"● Bắt đầu"` (khi `phase === "idle"`).
  - Hiển thị hộp báo lỗi tiếng Việt gọn (`role="alert"`, `bg-alert-soft border-alert-line text-alert-ink`) khi `errorMessage` khác rỗng.
  - Đảm bảo không tràn ngang ở màn hình `360px` (`min-w-0`, `flex-wrap`, `break-words`).

### 8. Kiểm thử tự động (tạo mới)
- `test/soniox-key-service.test.js`: >= 8 test kiểm tra `issueSonioxKey` (401 chưa đăng nhập, 403 admin không có caseId, 403 admin có caseId, 403 bác sĩ 1 xin key cho `CA-004` của bác sĩ 2, 404 ca không tồn tại, 400 caseId rỗng, 200 `{ mode: "demo" }` khi `DEMO_MODE=true` không gọi fetch, 503 khi `DEMO_MODE=false` thiếu `SONIOX_API_KEY`, 200 `{ mode: "live", temporaryApiKey }` với mock fetch đúng URL/headers/body, 502 khi Soniox lỗi và thông báo lỗi không chứa key gốc).
- `test/soniox-transcript.test.js`: >= 7 test kiểm tra `createTranscriptAssembler`, `splitDemoSpeechChunks`, `buildSonioxStartConfig` (ghép token non-final rồi chốt final không nhân đôi chữ, tách nhãn `[Người nói 1]` / `[Người nói 2]` khi đổi speaker, nối tiếp vào `baseText` có sẵn, `flushPendingAsFinal` giữ lại chữ đang nói dở khi rớt mạng, config đúng `stt-rt-v6` + `language_hints: ["vi", "en"]` + `enable_speaker_diarization: true`).

## Tiêu chí nghiệm thu
1. Mã nguồn client và bundle build ra không chứa `SONIOX_API_KEY`; không có biến `NEXT_PUBLIC_SONIOX*`.
2. `POST /api/soniox-key` trả `401` khi chưa đăng nhập; trả `403` cho `admin`; trả `403` khi `bacsi1` gửi `caseId: "CA-004"` của `bacsi2` (kiểm qua `canViewCase`); kèm header `Cache-Control: no-store`.
3. Khi `DEMO_MODE=true`, `/api/soniox-key` trả `{ mode: "demo" }` (không trả key, không gọi ra ngoài) và giao diện chạy luồng chữ mô phỏng từng cụm kèm badge `"Chế độ Demo"`.
4. Khi `DEMO_MODE=false` mà thiếu `SONIOX_API_KEY`, `/api/soniox-key` trả `503` tiếng Việt gọn, không lộ tên biến `.env`.
5. Ở chế độ Live, trình duyệt nối `wss://stt-rt.soniox.com/transcribe-websocket` với subprotocol `["soniox-api-key", temporaryApiKey]`, gửi config `stt-rt-v6` (`language_hints: ["vi", "en"]`, `enable_speaker_diarization: true`), hiện badge `"Soniox Live"`.
6. Không lưu file âm thanh, không gom mảng chunk `Blob`, không gửi âm thanh về server Next.js, không `console.log` lời nói hay key/token.
7. Bấm Dừng tắt toàn bộ track micro ngay, gửi `""` và đợi `finished: true` (tối đa 2 giây) rồi đóng socket.
8. Mất mạng, từ chối micro hoặc đổi ca khám lúc đang ghi đều tắt sạch mic + socket, giữ nguyên 100% chữ đã nhận của ca cũ và không ghi nhầm sang ca mới.
9. Khối `01 · Lời trao đổi` gọn đẹp ở `360px` không thanh cuộn ngang; mỗi file mới dưới ~200 dòng, đóng gói đúng thư mục `lib/soniox/`, `hooks/`, `app/api/soniox-key/`, `components/doctor/`, có chú thích tiếng Việt vừa đủ.
10. `npm run lint`, `npm test` (toàn bộ test cũ + mới), `npm run build` đều PASS; không cài thêm thư viện `npm`.

## Lỗi cần sửa
(đã xử lý xong toàn bộ vòng sửa 1; lint, 56/56 test, build và cả 2 vòng soát chéo đều ĐẠT / NHẬN)
