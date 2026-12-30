# T124: Trang "Hỏi bệnh" bước P1 (chưa lưu server)

Người dùng duyệt ngày 30/12/2026 ("bắt đầu P1 trang hỏi bệnh"). Thiết kế gốc: `docs/03-san-pham/ai-hoi-benh-de-xuat-thiet-ke.md`, mẫu bấm thử: `docs/06-design/ai-hoi-benh-mau-giao-dien.html` (ĐỌC CẢ HAI trước khi làm). P1 = trang hỏi bệnh dùng Soniox thật, dữ liệu giả, CHƯA lưu lên server (P2 mới lưu).

## Luật chung (bắt buộc)
- Chỉ dữ liệu giả. KHÔNG đọc `.env*` (chỉ `.env.example`). Không thêm thư viện. Mỗi tệp < 200 dòng (kể cả dòng trống), comment tiếng Việt ở chỗ quan trọng.
- KHÔNG lưu âm thanh, KHÔNG ghi `localStorage`/`sessionStorage`/IndexedDB/cookie, KHÔNG gọi API lưu, KHÔNG `console.*`, không log chữ bệnh nhân nói. Câu trả lời chỉ nằm trong bộ nhớ của trang (mất khi đóng tab).
- Không chẩn đoán, không kê đơn, không gợi ý thuốc. Bộ câu hỏi mẫu chỉ hỏi và ghi lại điều bệnh nhân khai.
- Next.js ở đây là bản mới có thay đổi lớn: đọc `node_modules/next/dist/docs/` (phần về page, Suspense, `cacheComponents`) trước khi viết trang; xem `app/page.js` làm mẫu (Suspense + `getSessionUser` + `redirect(buildLoginPath(...))`).
- Tailwind v4: dùng màu/font đã khai báo trong `@theme` ở `app/globals.css` (ink, muted, line, page, paper, brand, ok, danger, warn...). KHÔNG tạo `tailwind.config.js`. Dùng được ở rộng 360px: không tràn ngang, nút đáp án cao ≥ 56px, nút phụ ≥ 48px, chữ câu hỏi lớn.
- Khóa Soniox: chỉ lấy tạm qua `requestSonioxSessionKey(caseId, signal)` (xuất từ `hooks/soniox-recorder-helpers.js`), mở phiên bằng `openSonioxLiveSession` (`lib/soniox/live-client.js`). KHÔNG sửa `lib/soniox/*`, `hooks/use-soniox-recorder.js`, `hooks/soniox-recorder-helpers.js`, `app/api/*`.

## Chia việc: hai agent, hai nhóm tệp tách rời (không đụng tệp của nhau)

### Agent A: logic thuần + test (tệp: `lib/hoi-benh/*`, `test/t124-*.test.js`)
Hợp đồng hàm (agent B dựa vào đúng tên và chữ ký này):

`lib/hoi-benh/question-bank.js`
- `export const SAMPLE_QUESTIONS` mảng 8 câu GIẢ. Mỗi câu: `{ id, group, text, kind, options?, required?, showIf? }`; `kind` thuộc `"chon_mot"|"chon_nhieu"|"noi_tu_do"|"so"`; `options` = `[{ id, label, keywords? }]` (`keywords` = các từ nói ngắn khớp đáp án, viết thường không dấu, ví dụ `["co","dung"]`); `showIf` = `{ questionId, anyOf: [optionId] }` (chỉ hiện khi câu trước đã chọn một trong các đáp án đó).
- Gợi ý nội dung: lý do đến khám (nói tự do), triệu chứng (chọn nhiều: đau đầu, sốt, ho, khó thở, khác), mấy ngày rồi (số), có dị ứng thuốc không (chọn một Có/Không), dị ứng thuốc gì (nói tự do, `showIf` câu dị ứng = Có), đang dùng thuốc gì (nói tự do), hút thuốc (chọn một: Không/Có/Đã bỏ), điều khác muốn nói (nói tự do, không bắt buộc).

`lib/hoi-benh/session-state.js` (reducer thuần, không React)
- `createInitialState(questions)` → `{ questions, answers: {}, index: 0, finished: false }`. Mỗi `answers[questionId]` = `{ choiceIds: [], speech: "", typed: "", skipped: false, edited: false }`.
- `getVisibleQuestions(questions, answers)` → mảng câu đang hiện (tính theo `showIf`).
- `reduce(state, action)` với `action`: `{type:"select", optionId}` (chon_mot: thay thế; chon_nhieu: bật/tắt), `{type:"speech", text}`, `{type:"typed", text}`, `{type:"skip"}`, `{type:"next"}`, `{type:"prev"}`, `{type:"finish"}`, `{type:"edit", questionId, patch}` (sửa ở màn Xem lại, đặt `edited:true`), `{type:"reset"}`. Mọi action tác động lên câu hiện tại (theo `index` trên danh sách câu đang hiện); `index` luôn nằm trong khoảng hợp lệ; `next` ở câu cuối đặt `finished:true`; chọn lại đáp án sau khi `showIf` đổi thì câu bị ẩn không còn tính vào kết quả.
- `getCurrentQuestion(state)` → câu hiện tại hoặc `null`; `getProgress(state)` → `{ current, total }` (current bắt đầu từ 1).
- `buildAnswerList(state)` → mảng theo thứ tự câu đang hiện: `{ questionId, text, kind, choiceIds, choiceLabels, speech, typed, way, edited }` với `way` là `"chon"|"noi"|"go"|"bo-qua"|"chua-tra-loi"`.

`lib/hoi-benh/speech-utils.js`
- `SILENCE_MS_DEFAULT = 1200`.
- `stripSpeakerLabels(text)` bỏ nhãn `[Người nói X]:` do Soniox gắn (xem `lib/soniox/transcript-assembler.js`), gom khoảng trắng.
- `matchSpokenOption(question, text)` → `optionId | null`: chỉ khớp khi CẢ câu nói (sau bỏ dấu, bỏ dấu câu, chữ thường; dùng `normalizeNoAccent` từ `lib/merge/pii-and-rx-guard.js`) bằng đúng một `keywords` của đúng MỘT đáp án; chỉ áp dụng cho `chon_mot`; nhập nhằng hoặc không khớp thì `null`.
- `isSilenceElapsed({ lastChangeAt, now, silenceMs })` → boolean (false nếu `lastChangeAt` là null).
- `createSpeechSegmenter()` → `{ update(fullText, { discard }), markBoundary(), resetSession() }`. Soniox trả về chuỗi DỒN của cả phiên nên cần cắt theo từng câu: `update` trả `{ text, changed }` với `text` = phần chữ sau mốc (đã bỏ nhãn người nói, đã trim), `changed` = có khác lần trước; `discard:true` (đang đọc to bằng loa) thì dời mốc tới cuối chuỗi và trả `{ text:"", changed:false }`; `markBoundary()` đặt mốc tại cuối chuỗi đã thấy gần nhất và xoá chữ hiện tại (gọi khi sang câu mới); `resetSession()` đặt mốc về 0 (gọi khi mở lại phiên mic mới); chuỗi ngắn hơn mốc (phần tạm thời bị thay) thì kéo mốc về cuối chuỗi, không lỗi.

Test (`test/t124-*.test.js`, `node:test`): ngân hàng câu hỏi hợp lệ (id duy nhất, `showIf` trỏ tới câu đứng trước và đáp án có thật, câu chọn có ≥ 2 đáp án, không có tên/số điện thoại thật), reducer (chọn một/chọn nhiều, `showIf` ẩn/hiện, next/prev/biên, skip, edit, finish, reset, `buildAnswerList` đủ 5 giá trị `way`), segmenter (cắt theo mốc, discard, chuỗi ngắn lại, resetSession, nhãn người nói), `matchSpokenOption` (khớp, nhập nhằng, "không" không khớp nhầm "có", câu dài không khớp), `isSilenceElapsed`.

### Agent B: giao diện + hook (tệp: `hooks/use-hoi-benh-*.js`, `components/hoi-benh/*`, `app/hoi-benh/page.js`)
- `app/hoi-benh/page.js`: server component như `app/page.js` (Suspense, `getSessionUser`, chưa đăng nhập thì `redirect(buildLoginPath("/hoi-benh"))`). Chỉ vai `doctor` dùng được; vai khác hiện câu thông báo ngắn. Lấy danh sách ca qua `listCasesForUser(user)` (chỉ truyền `id` và nhãn ngắn xuống client, không truyền cả bản ghi ca) để nhân viên CHỌN mã ca (không gõ tay; vì `/api/soniox-key` kiểm quyền theo ca). Không đụng `app/page.js`, KHÔNG thêm liên kết ở trang chủ (người dùng tự quyết sau).
- `components/hoi-benh/hoi-benh-app.js` (client): máy trạng thái 3 màn `chuan-bi` → `hoi` → `xem-lai`, giữ reducer của agent A bằng `useReducer`. `prep-screen.js`, `question-screen.js`, `review-screen.js` tách riêng cho đủ < 200 dòng/tệp.
- Màn Chuẩn bị: chọn mã ca, công tắc "Đọc to câu hỏi", công tắc "Dùng tai nghe (cho phép nói chen khi máy đang đọc)", ô đồng ý (chữ MẪU ghi rõ "nội dung đồng ý do pháp lý quyết"), nút Bắt đầu. Bấm Bắt đầu mới xin khóa và mở mic (cần bấm tay để trình duyệt cho phép micro/giọng đọc).
- Màn Hỏi: thanh tiến độ "2/8", nút Câu trước, thẻ câu hỏi chữ lớn, đáp án là nút lớn; chon_mot chọn xong sang câu kế sau 150 ms, không có bước xác nhận; chon_nhieu có nút "Tiếp tục"; ô chữ hiện lời đang nói theo thời gian thực; chấm nhấp nháy báo mic đang mở; luôn thấy "Nhập tay" và "Bỏ qua"; có Kết thúc sớm.
- `hooks/use-hoi-benh-mic.js`: MỘT phiên Soniox cho cả buổi (xin khóa một lần, không đóng mở mỗi câu), trả `{ micState, fullText, start, stop, restart }`; nếu phiên tự kết thúc hoặc lỗi giữa chừng thì `micState` báo mất mic và có nút "Bật lại mic" (mở phiên mới, gọi `resetSession()` của segmenter, GIỮ NGUYÊN mọi câu đã trả lời); chế độ `demo` (server không có khóa) thì hiện nhãn "Chế độ Demo: không có giọng nói thật, hãy chọn đáp án hoặc nhập tay". Hủy sạch (abort + tắt track mic) khi rời trang hoặc bấm Kết thúc.
- `hooks/use-hoi-benh-session.js`: nối reducer + mic + giọng đọc. Chữ nói đi qua `createSpeechSegmenter`; `noi_tu_do`/`so`: im lặng `SILENCE_MS_DEFAULT` sau lần chữ đổi cuối (`isSilenceElapsed`, dùng một `setInterval` ~200 ms duy nhất, dọn khi rời) thì lưu `speech` rồi sang câu kế; `chon_mot`: lời nói khớp `matchSpokenOption` thì chọn đáp án và sang câu kế theo cùng luật im lặng, không khớp thì giữ làm ghi chú `speech`, KHÔNG tự sang câu. Sang câu mới thì gọi `markBoundary()`.
- Đọc to: `window.speechSynthesis` (không thêm thư viện; tiếng Việt `vi-VN`; trình duyệt không hỗ trợ thì bỏ qua êm). Đang đọc mà không bật tai nghe thì gọi `update(fullText, { discard: true })` để loa không dội vào mic thành "lời bệnh nhân"; bật tai nghe thì cho nói chen: có chữ mới thì `speechSynthesis.cancel()`. Bấm đáp án hoặc Bỏ qua cũng `cancel()`.
- Màn Xem lại: mỗi câu một thẻ (đáp án đã chọn + ô chữ nói + ô chữ gõ, sửa trực tiếp qua action `edit`), cảnh báo "máy có thể nghe nhầm tên thuốc và số, hãy kiểm lại", nút "Làm lại buổi hỏi" (action `reset` + `resetSession()`). Ghi rõ trên màn: "Bản tạm trong bộ nhớ trang, chưa lưu vào ca" (nút Gửi vào ca là P3, KHÔNG làm). Dùng `hooks/use-leave-warning.js` (`useLeaveWarning(true)` khi đã có câu trả lời) để trình duyệt hỏi lại khi đóng tab.
- Truy cập: nút có nhãn chữ, `aria-live="polite"` cho ô chữ đang nói, điểm bấm đủ lớn, thứ tự Tab hợp lý.

## Tiêu chí nghiệm thu
`npx eslint .`, `node --test` các test T124, `npm test`, `npm run build` đạt (trừ `project-layout-rules` lỗi riêng do `.git` của worktree). Agent A báo số test và 5 lỗi cố ý (mutation) đều làm test đỏ. Agent B báo: tệp tạo (số dòng), cách đã kiểm 360px (không cần chạy mic thật), xác nhận không có `console.*`, `localStorage`, `fetch` nào ngoài `/api/soniox-key`. Cả hai KHÔNG commit, KHÔNG push.
