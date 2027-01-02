# T127 vòng sửa: khối "Số đo" không được làm mất số

T127 đã vào `main` (PR #155). Việc này làm trên nhánh mới `t127-sua-mat-so-do`. Brief gốc: `docs/giao-viec/t127-khoi-so-do-nhap-tay.md` (nếu nhánh chưa có tệp này thì bỏ qua, brief này đủ để làm).

## Lỗi cần sửa

### Lỗi 1 (nặng): nhận nháp Claude làm mất số đã nhập
- Nhập tay Trái 128/82. Nháp đang là chữ tự do (mất tiêu đề mục). Nhận nháp Claude có 130/85 và bấm xác nhận thay.
- Hiện nay: 4a thành 130/85, không có đề xuất nào để lấy lại 128/82.
- Nguyên nhân: `planClaudeDraft` (`lib/claude-draft/accept-plan.js`) thay trọn nháp, không xét số trong `measures`. Nháp bình thường không bị lỗi này.

### Lỗi 2 (nặng): số chung trong ghi chú biến mất
- Ghi chú "Huyết áp 130/85. Nhịp tim 76" (không ghi tay nào), nhập tay Trái 128/82 và nhịp tim 90.
- Hiện nay: 4a chỉ còn số tay Trái; 130/85 và 76 mất, không có cảnh báo.
- Nguyên nhân: `lib/measures/apply-measures.js` xóa `bpGeneral`, `hrGeneral`; `lib/measures/conflicts.js` không xét hai số này.

### Lỗi nhẹ
3. Ghi chú và số nhập khác nhau ở bảng PI (PI, PR) thì không có cảnh báo.
4. Huyết áp, nhịp tim, PR nhận số lẻ: gõ `128,5` ra `128.5/82`.
5. SpO2 ghi chú 97,5 và nhập 97,5 vẫn báo "khác số vừa nhập".
6. Ô Sóng gõ `đều | không`: chữ "không" bị đọc sang cột PR(T).
7. Chỉ nhập tâm thu hoặc chỉ tâm trương: số chưa vào nháp mà không có lời báo.

## Thiết kế đã chốt

### Lỗi 1
- `planClaudeDraft` nhận thêm `measures = null`. Không truyền thì kết quả giống hệt hiện nay. `hooks/use-auto-draft.js` truyền `latest.measures`.
- Chỉ áp dụng khi nháp cũ mất cấu trúc và bác sĩ đã đồng ý thay (`allowReplace`).
- Xét đúng các mục có số nhập: 4a khi có huyết áp đủ cặp, nhịp tim hoặc SpO2; 4d khi có nhiệt độ; 4e khi có PI, PR hoặc Sóng. Viết một hàm thuần trong `lib/measures/overlay.js` trả danh sách mục này.
- Với mỗi mục đó, nếu bản Claude khác bản tự ghép (`fresh`, đã có số nhập):
  - Nháp dùng bản tự ghép, nên số bác sĩ nhập còn nguyên.
  - Bản Claude của mục đó thành đề xuất (`offers`, `from: "claude"`) để bác sĩ chọn, vì nó có thể có số khác mà bản tự ghép không có (ví dụ SpO2 97%).
  - Bản Claude giống khung mẫu trống thì không tạo đề xuất.
- Mục không có số nhập: giữ cách làm hiện nay, lấy bản Claude.
- Bác sĩ tự bấm "Dùng bản mới" thì vẫn dùng bản Claude như luật hiện có. Không đổi `draft-sync.js`.

### Lỗi 2
- Số chung khác với **mọi** tay đã nhập, xét riêng huyết áp và nhịp tim:
  - Mới nhập một tay: nháp 4a giữ số chung ở một dòng riêng, ngay dưới dòng `Áp huyết: ...`, và khối Số đo có cảnh báo.
  - Đã nhập đủ hai tay: chỉ cảnh báo, không thêm dòng vào nháp.
- Số chung trùng với một tay đã nhập: coi là cùng một lần đo, không thêm dòng, không cảnh báo.
- Dòng thêm viết đúng dạng sau, có số nào ghi số đó:
  `  Ghi chú ghi thêm: huyết áp 130/85 mmHg, nhịp tim 76 l/p (không ghi tay nào)`
- Không được mở đầu dòng bằng "Huyết áp" hay "Áp huyết" vì bộ đọc nháp coi đó là tiêu đề.
- Dòng `Áp huyết: T: ... / P: ... | Nhịp tim: ... | SpO2: ...` giữ nguyên cách viết. Không tự đoán số chung là của tay Phải.
- Cảnh báo: `Huyết áp: ghi chú ghi 130/85 (không rõ tay), khác số vừa nhập`. Nhịp tim tương tự.
- Số chung đi từ `applyMeasuresToData` sang `buildSection4Lines` bằng hai trường mới `bpUnsided`, `hrUnsided`. Không nhập số đo thì hai trường này không có và nháp giống hệt cũ.

### Lỗi nhẹ
- 3: cảnh báo ghi rõ kinh, bên và loại số, ví dụ `Phổi PI(T): ghi chú ghi 5,2, khác số vừa nhập 7,7`. So bằng số, không so bằng chữ.
- 4: tâm thu, tâm trương, nhịp tim, PR chỉ nhận số nguyên; số lẻ thì hiện "Kiểm tra lại số". SpO2, nhiệt độ, PI vẫn nhận số lẻ.
- 5: so SpO2 bằng số; cảnh báo hiện dấu phẩy thập phân.
- 6: khi đưa Sóng vào nháp, đổi `|` và xuống dòng thành dấu cách.
- 7: dưới hàng của tay đó hiện "Cần đủ tâm thu và tâm trương thì huyết áp mới vào nháp".

## Được sửa
- `lib/measures/` (các tệp đang có), `lib/claude-draft/accept-plan.js`, `hooks/use-auto-draft.js` (chỉ truyền thêm `measures`), `lib/merge/viet-y-draft-sections.js` (chỉ dòng thêm ở 4a), `components/doctor/measures-panel.js`.
- Mới: `test/t127b-khong-mat-so-do.test.js`.
- `docs/nhat-ky.md`: thêm mục "T127 vòng sửa" ở cuối.

## Không làm
- Không sửa `lib/auto-draft/draft-sync.js`, `lib/word-export/`, `lib/word-preview/`, bộ đọc ghi chú, test đang có, `docs/README.md`.
- Không nối máy đo, không đọc từ mic. Ô số chưa tự cập nhật khi máy đo đưa số vào là việc của T129.
- Không gửi số đo cho AI, không lưu database hay trình duyệt, không log số đo. Không thêm thư viện.
- Nếu một test đang có mâu thuẫn với thiết kế này thì dừng ở đó và báo, không sửa test.

## Test bắt buộc (dữ liệu giả, tệp mới)
1. Lỗi 1: nháp chữ tự do, nhập 128/82, Claude có 130/85 và SpO2 97%. Kết quả: 4a có 128/82; có đề xuất `sec4a` từ Claude chứa 130/85 và 97%; mục 2a lấy từ bản Claude.
2. Như ca 1 nhưng chỉ nhập huyết áp, Claude có nhiệt độ: 4d lấy bản Claude, không có đề xuất `sec4d`.
3. Claude không có số ở 4a: nháp giữ 128/82, không có đề xuất `sec4a`.
4. Không truyền `measures`: `planClaudeDraft` trả kết quả giống hệt khi truyền `null`, và 4a là bản Claude.
5. Sau ca 1, chạy `applyAutoDraft`: 128/82 còn nguyên. Đổi số nhập thành 130/80 thì nháp cập nhật theo.
6. Lỗi 2, nhập một tay: nháp có `T: 128/82 / P: [chưa có]`, có dòng "Ghi chú ghi thêm" với 130/85 và 76, có hai cảnh báo.
7. Nhập đủ hai tay, khác số chung: không có dòng thêm, có cảnh báo. Số chung trùng một tay: không dòng thêm, không cảnh báo.
8. Chỉ huyết áp chung bị khác, nhịp tim không có: dòng thêm chỉ có huyết áp.
9. Nháp ở ca 6 đọc lại bằng `parseDraftForVietYTemplate`: dòng huyết áp và dòng thêm đều nằm trong `sec4a`, không mục nào bị lệch.
10. PI: ghi chú Phổi T 5,2, nhập 7,7 thì có cảnh báo; nhập 5,2 thì không.
11. `128,5` bị chặn ở tâm thu, tâm trương, nhịp tim, PR; `97,5` ở SpO2 và `36,5` ở nhiệt độ vẫn nhận.
12. SpO2 97,5 ở cả hai bên: không cảnh báo.
13. Sóng `đều | không`: đọc lại ra cột Sóng là "đều không", hai cột PR trống.

## Xong khi
- Ca 1, 3, 6, 7, 10, 11, 12, 13 phải đỏ với code cũ và xanh với code mới.
- `npm run lint`, `npm test`, `npm run build` đạt.
- Mỗi tệp code và tệp test mới dưới 200 dòng, comment tiếng Việt ở chỗ quan trọng.

Chỉ chạy các lệnh được phép: `git status --short`, `git diff`, `git diff --stat`, `git log --oneline -5`, `git branch --show-current`, `npm run lint`, `npm test`, `npm run build`. Không commit, không push. Không gọi `codex_delegate`. Không đọc `.env*` và `node_modules`.

Báo cáo cuối bằng tiếng Việt: tệp đã sửa, kết quả lint, test, build, việc chưa làm được.

## Vòng 2 (sau soát độc lập)

Vòng 1 đã đạt và đã commit. Chỉ sửa thêm 4 điểm dưới, giữ nguyên mọi hành vi khác của vòng 1.

1. **PR ghi kèm đơn vị** (`lib/measures/conflicts.js`): ghi chú `Phổi | 5,2 | 5,4 | 72 | 74 l/p | đều`, nhập PR(P) 90 thì phải báo `Phổi PR(P): ghi chú ghi 74, khác số vừa nhập 90`. Bỏ đuôi `l/p`, `bpm`, `lần/phút`, `nhịp/phút` trước khi đọc số PR.
2. **Số chưa chắc `[..?]`**: so phần số bên trong, cho mọi loại số đo.
   - Trùng số nhập: không cảnh báo, không thêm dòng "Ghi chú ghi thêm".
   - Khác: cảnh báo, số ghi kèm chữ "(chưa chắc)", ví dụ `Trán: ghi chú ghi 37,2 (chưa chắc), khác số vừa nhập 36,5`. Huyết áp và nhịp tim không rõ tay vẫn theo luật vòng 1, dòng thêm giữ nguyên dạng `130/[85?]`.
   - SpO2 `[97?]` bộ đọc ghi chú không nhận: để nguyên, không sửa bộ đọc.
3. **Đề xuất trống** (`lib/claude-draft/accept-plan.js`): so bản Claude với khung mẫu sau khi bỏ khoảng trắng cuối từng dòng. Chỉ khác khoảng trắng thì không tạo đề xuất.
4. **Nháp còn đủ mục nhưng là khung trống do bác sĩ dán vào**: `draft` = khung mẫu, `sync = null`, đã nhập 128/82, Claude có 130/85. Hiện 4a thành 130/85, không có đề xuất. Phải giống lỗi 1: nháp giữ 128/82, bản Claude thành đề xuất. Áp dụng cho mọi mục có số nhập mà `planClaudeDraft` vừa lấy bản Claude thay vào; mục bác sĩ đã tự sửa chữ thì giữ luật hiện có.

Test, thêm tệp mới `test/t127c-so-do-vong-2.test.js`: mỗi điểm ít nhất một ca đỏ với code vòng 1. Thêm ca 4d và 4e có số nhập khi nhận nháp Claude (nháp mất cấu trúc), và ca không truyền `measures` thì `planClaudeDraft` giống hệt vòng 1 với nháp khung trống.
Được sửa: `lib/measures/conflicts.js`, `lib/measures/apply-measures.js`, `lib/claude-draft/accept-plan.js`, tệp test mới. Không sửa `docs/`. Các quy định khác và mục "Xong khi" như trên.
Máy đang chạy nhiều việc: nếu chỉ test đo tốc độ hoặc test hẹn giờ cũ đỏ thì chạy lại một lần và ghi rõ trong báo cáo.

## Vòng 3 (cuối, nhỏ)

Vòng 2 đã đạt và đã commit. Chỉ sửa 4 điểm dưới.

1. **Mất cảnh báo nhịp tim có chữ lạ** (`lib/measures/conflicts.js`): ghi chú `Nhịp tim [7x?]`, `[76 hoặc 78?]`, `[khoảng 76?]`, có hoặc không ghi tay, nhập Trái 90 và Phải 84 thì hiện không báo gì. Khi có chữ nhưng không đọc được thành số thì báo bằng nguyên văn như vòng 1, ví dụ `Nhịp tim: ghi chú ghi [7x?] (không rõ tay), khác số vừa nhập`. Làm tương tự cho huyết áp.
2. **Chữ cảnh báo**: `76 (chưa chắc) (không rõ tay)` đổi thành `76 (chưa chắc, không rõ tay)`. Cập nhật ca 2b trong `test/t127c-so-do-vong-2.test.js` theo câu này.
3. **Khung trống dán vào có dấu cách cuối dòng** (`lib/claude-draft/accept-plan.js`): khung mẫu thêm một dấu cách cuối mỗi dòng, `sync = null`, nhập 128/82, Claude có 130/85 thì phải ra như khung dán đúng: 4a giữ 128/82, bản Claude thành đề xuất. Chỉ xử lý trong `accept-plan.js`, không sửa `draft-sync.js`; ô có chữ bác sĩ thì không đụng.
4. **Test thỉnh thoảng đỏ** (`test/claude-draft.test.js`, ca "che SĐT giả ở cả 3 trường"): phép tìm `"345"` trúng phần mili giây của `createdAt`, `expiresAt`. Chỉ tìm trong `banNhap`, `choChuaChac`, `canhBao`. Không đổi gì khác trong tệp này.

Thêm ca cho điểm 1 và 3 vào `test/t127c-so-do-vong-2.test.js`, tệp vẫn dưới 200 dòng. Chỉ sửa các tệp nêu trong 4 điểm trên. Các quy định khác và mục "Xong khi" như trên.
