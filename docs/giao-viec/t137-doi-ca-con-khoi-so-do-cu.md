# T137: đổi ca mà khối "Số đo" của ca cũ vẫn còn trên màn hình

Nhánh: `t137-doi-ca-so-do`. Lỗi có sẵn trên `main` từ T127.

## Lỗi
Trong `components/doctor/sources-grid.js`, `MeasuresPanel` và `TempSourceBar` là hai phần tử anh em cùng `key={caseId}`. React báo "two children with the same key" và giữ lại khối cũ khi đổi ca. Ở CA-001 gõ 135, sang CA-002 vẫn thấy khối có 135; gõ số vào khối đó thì số vào CA-001.

## Cần làm
1. Đổi key của `MeasuresPanel` thành ``key={`so-do-${caseId}`}``. Giữ nguyên `TempSourceBar key={caseId}` (test cũ đang kiểm).
2. Thêm comment tiếng Việt ngắn nói vì sao các khối anh em phải có key khác nhau.
3. Test mới `test/t137-doi-ca-so-do.test.js`: lấy mọi `key={...}` của các phần tử con TRỰC TIẾP trong khung của `sources-grid.js` (không tính `HandwritingNoteBar` nằm trong `footer`), kiểm không có hai key trùng nhau, và key của `MeasuresPanel` có chứa `caseId` (đổi ca phải tạo khối mới). Test phải đỏ với mã cũ.

## Không được
- Sửa tệp khác ngoài `sources-grid.js` và tệp test mới. Không sửa test cũ. Không thêm thư viện.
- Commit, push, đọc `.env*`.

## Xong khi
`npm run lint`, `npm test`, `npm run build` đạt; báo đúng kết quả thật.
