# T125: Tách logic "quyết định khi im lặng" của trang Hỏi bệnh ra hàm thuần và thêm test

Reviewer của T124 chỉ ra phần dễ sai nhất của trang Hỏi bệnh (quyết định khi bệnh nhân nói xong, đua hẹn giờ) nằm trong hook `hooks/use-hoi-benh-session.js` nên chưa có test. T125 chỉ tách logic và thêm test, KHÔNG đổi giao diện, KHÔNG thêm tính năng.

## Luật chung
Chỉ dữ liệu giả. KHÔNG đọc `.env*`. Không thêm thư viện. Mỗi tệp < 200 dòng, comment tiếng Việt, không `console.*`, không lưu gì ra ngoài bộ nhớ trang. Không sửa `lib/soniox/*`, `app/api/*`, `app/page.js`. Không commit, không push.

## Việc làm
1. Tạo `lib/hoi-benh/silence-decision.js` với `decideOnSilence({ question, text, currentSpeech })` thuần, trả `{ actions, navigate }`: `actions` là mảng action cho reducer (`{type:"select",optionId}` hoặc `{type:"speech",text}`), `navigate` là true nếu phải sang câu kế sau đó. Luật (đang nằm trong khối `setInterval` của hook):
   - `chon_mot`: lời nói khớp đúng một đáp án (`matchSpokenOption`) thì `[select]` và `navigate:true`; không khớp thì `[speech]` NỐI vào `currentSpeech` (cách nhau 1 dấu cách) và `navigate:false`.
   - `chon_nhieu`: `[speech]` nối vào `currentSpeech`, `navigate:false`.
   - `noi_tu_do` và `so`: `[speech]` NỐI vào `currentSpeech` (sửa nhỏ: trước đây ghi đè nên quay lại Câu trước rồi nói tiếp thì mất lời cũ), `navigate:true`.
   - `text` rỗng sau trim hoặc `question` null thì `{ actions: [], navigate: false }`.
2. Sửa `hooks/use-hoi-benh-session.js` dùng hàm mới trong khối `setInterval` (giữ nguyên `mark()`/`act` đúng như hiện nay: `navigate` thì dispatch các action rồi `act({type:"next"})`, không thì dispatch rồi `mark()`); bỏ `addNote` nếu thừa. Hành vi còn lại KHÔNG đổi.
3. Test `test/t125-silence-decision.test.js`: đủ 4 kiểu câu, khớp/không khớp/nhập nhằng, nối ghi chú, text rỗng, question null. Thêm các ca biên cho reducer/segmenter vào `test/t125-hoi-benh-edge.test.js`: `next` khi đã `finished` không tăng index; `prev` xoá `finished`; `edit` làm câu phụ thuộc bị ẩn thì không còn trong `buildAnswerList` và index vẫn hợp lệ; segmenter với nhãn `[Người nói 1]:` nằm đúng tại mốc; `markBoundary` rồi chuỗi dài ra tiếp.

## Nghiệm thu
`npx eslint .`, `node --test test/t125-*.test.js`, `npm test` (chấp nhận đúng 1 lỗi `project-layout-rules` do `.git` của worktree), `npm run build`. Báo: tệp đổi (số dòng), số test, và 3 lỗi cố ý (ví dụ đổi `navigate` ở `so`, bỏ nối ghi chú, đổi điều kiện khớp) làm trên BẢN SAO đều làm test đỏ.
