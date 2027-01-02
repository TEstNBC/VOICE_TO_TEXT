# T134: bác sĩ xác nhận số đo nghe được từ lời nói (phần cuối của Việc 6)

`extractVietYClinicalData(...).spokenVitals` đã lấy được nhiệt độ ba vị trí và huyết áp hai tay từ lời nói (T130), nhưng chưa nơi nào trong app dùng. Việc này hiện các số đó trong khối "Số đo" dưới dạng **đề xuất**. Bác sĩ bấm xác nhận thì số mới vào ô và vào bệnh án.

Dạng dữ liệu, không đổi: `forehead`, `palm`, `sole` là `null` hoặc `{ value, display, changed, previous }`; `bpLeft`, `bpRight` là `null` hoặc `{ sys, dia, display, changed, previous }`. Bộ đọc lời nói đang được sửa ở nhánh khác: **không sửa** `lib/merge/viet-y-spoken-*.js`, và test không được phụ thuộc cách đọc câu khó, chỉ dùng câu đơn giản ("trán 36,5", "huyết áp tay trái 128/82").

## Thiết kế

1. Hàm thuần mới `lib/measures/spoken-suggestions.js`:
   - `buildSpokenSuggestions(speechText, measures)` trả danh sách theo thứ tự cố định: huyết áp Trái, huyết áp Phải, Trán, Lòng bàn tay, Lòng bàn chân. Mỗi mục: `{ key, label, display, entries: [[path, value], ...], current, changedFrom }`.
   - Chỉ lấy từ `speechText`, không lấy từ ghi chú viết tay.
   - Số nghe được trùng số đang có trong ô: không tạo đề xuất.
   - Ô đang có số khác: vẫn tạo, `current` là số đang có và nguồn của nó (gõ tay, máy đo), để hiện cho bác sĩ so.
   - Huyết áp mới có một trong hai số ở ô thì coi là khác; `current` ghi phần đang có.
   - Số ngoài `MEASURE_RANGES` hoặc cặp huyết áp không hợp lệ: không tạo.
   - `changedFrom` là số trước khi bác sĩ nói lại (`previous`), rỗng nếu không có.
2. Thành phần mới `components/doctor/spoken-suggestions.js`, đặt ở đầu khối "Số đo" (`measures-panel.js`), chỉ hiện khi có đề xuất:
   - Tiêu đề "Số nghe được, chờ bác sĩ xác nhận".
   - Mỗi dòng: tên và số, ví dụ "Trán: 36,5 °C"; nếu có `changedFrom` thì thêm "(nói lại, trước đó 36,2)"; nếu có `current` thì thêm "Ô đang có 36,8 (gõ tay)".
   - Hai nút cao ít nhất 44px: "Dùng số này" và "Bỏ qua". Khi ô đang có số khác, nút thứ nhất ghi "Thay bằng số này". Nút có `aria-label` kèm tên vị trí đo.
   - Bấm dùng: ghi vào ô bằng `onChange(path, makeMeasure(value, "ghi_am"))`; huyết áp ghi cả tâm thu và tâm trương, không đụng nhịp tim. Ô hiện đúng số mới và nguồn "nghe từ mic".
   - Bấm bỏ qua: ẩn đúng đề xuất đó (theo vị trí và số). Bác sĩ nói số khác thì đề xuất mới lại hiện. Chỉ nhớ trong bộ nhớ trang; đổi ca thì quên.
   - Không có nút "dùng tất cả": mỗi số phải được xác nhận riêng.
   - Hồ sơ đang khoá (`isLocked`): không hiện khung đề xuất.
3. `MeasureField` giữ chữ đang gõ trong state riêng nên không tự đổi khi số được đặt từ ngoài. Phải xử lý để ô vừa xác nhận hiện số mới, mà **không** làm mất chữ đang gõ dở ở các ô khác. Cách gợi ý: đổi `key` của đúng ô vừa nhận số.
4. Số chưa xác nhận tuyệt đối không vào nháp, file Word, hay `measures`.
5. Dùng được ở 360px: dòng chữ tự xuống hàng, hai nút không tràn. Dùng màu và lớp đã có (`warn-soft`, `line`, `brand`...). Khung có `role="status"`, không cướp tiêu điểm khi đang gõ.

## Được sửa
- `components/doctor/measures-panel.js`; `components/doctor/measure-field.js` nếu thật cần.
- Mới: `lib/measures/spoken-suggestions.js`, `components/doctor/spoken-suggestions.js`, `test/t134-xac-nhan-so-nghe.test.js`.

## Không làm
- Không sửa `lib/merge/`, `lib/word-*`, `lib/claude-draft/`, `components/doctor/word-paper*`, `docs/`, test đang có.
- Không thêm thư viện, không log, không lưu database hay trình duyệt.
- Không tự điền số, không so với ngưỡng bệnh.

## Test bắt buộc
1. Mỗi vị trí đo cho ra đúng đề xuất, đúng `entries`; ghi vào `measures` bằng `setMeasure` rồi dựng nháp thì số vào đúng 4a, 4d.
2. Chưa xác nhận: nháp dựng từ `speechText` không có số đó ở 4a, 4d.
3. Trùng số: không đề xuất. Khác số: có `current` đúng số và nguồn. Huyết áp mới có một nửa.
4. Nói lại: có `changedFrom`.
5. Số chỉ có trong ghi chú viết tay: không đề xuất. `speechText` rỗng, `measures` null: danh sách rỗng, không lỗi.
6. Phần nhớ "Bỏ qua": tách thành hàm thuần để test; cùng số thì ẩn, số khác thì hiện lại.

## Xong khi
- `npm run lint`, `npm test`, `npm run build` đạt. Máy đang chạy nhiều việc: nếu chỉ test đo tốc độ hoặc test hẹn giờ cũ đỏ thì chạy lại một lần và ghi rõ trong báo cáo.
- Mỗi tệp dưới 200 dòng, comment tiếng Việt ở chỗ quan trọng.

Chỉ chạy các lệnh được phép: `git status --short`, `git diff`, `git diff --stat`, `git log --oneline -5`, `git branch --show-current`, `npm run lint`, `npm test`, `npm run build`. Không commit, không push. Không gọi `codex_delegate`. Không đọc `.env*` và `node_modules`.

Báo cáo cuối bằng tiếng Việt: tệp đã sửa, kết quả lint, test, build, việc chưa kiểm chứng được.
