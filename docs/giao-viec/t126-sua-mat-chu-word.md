# T126 vòng sửa: file Word tải về không được mất chữ

Sửa tiếp trên nhánh `t126-word-chu-that` (PR #156), không tạo nhánh mới. Brief gốc: `docs/giao-viec/t126-word-chu-that-dung-form.md`. Ba lỗi dưới đây tìm ra khi soát ngày 2/1/2027, chỉ có ở chế độ `"final"`.

## Lỗi cần sửa

### Lỗi 1 (nặng): mất cả dòng khi cuối dòng là chữ giữ chỗ
- Vào: `- Phát hiện cao huyết áp 2019, thuốc đang dùng: [BS điền]`
- Hiện nay: cả dòng biến mất, mất luôn "cao huyết áp 2019".
- Nguyên nhân: `isBlankLine` trong `lib/word-export/viet-y-inline-fill.js` bỏ mọi dòng có phần sau dấu `:` đầu tiên là chữ giữ chỗ, không xét phần trước dấu `:`.

### Lỗi 2 (nặng, ít gặp): mất dòng mạch thứ hai
- Vào, Mục 5 có hai dòng: `Định danh mạch viết tay: phù hoạt` và `Định danh mạch viết tay: trầm tế bên phải`.
- Hiện nay: chỉ in "phù hoạt". Nếu dòng đầu là `[BS điền]` thì mất luôn mạch thật ở dòng hai. Dòng ghi `không có` cũng mất.
- Nguyên nhân: `fillPulseTable` (`lib/word-export/viet-y-tables-fill.js`) chỉ lấy dòng đầu, còn `fillVietYInlineSections` bỏ hết các dòng có nhãn này.

### Lỗi 3 (nhẹ): chữ giữ chỗ giữa câu vẫn in ra
- Vào: `- Mạch: trái [BS điền], phải phù`. Hiện nay in nguyên `[BS điền]`, trái quy tắc 3 của brief gốc.

## Thiết kế đã chốt

### Lỗi 1: chỉ bỏ dòng khi nhãn là nhãn do code sinh ra
- Một dòng (hoặc một đoạn giữa hai dấu `|`) chỉ được coi là trống khi:
  - toàn bộ là chữ giữ chỗ, hoặc
  - phần sau dấu `:` là chữ giữ chỗ **và** phần trước dấu `:` khớp trọn một nhãn trong danh sách.
- Danh sách nhãn, so khớp cả nhãn từ đầu tới cuối, không phân biệt hoa thường:
  - Mục 1: Mã ca, Mã ca khám, Mã hồ sơ, Ngày khám, Phiên khám, Giới tính, Tuổi, Năm sinh, Chiều cao, Cân nặng, Thể trọng, BMI
  - Mục 2: Ghi âm hội thoại
  - Mục 4: Áp huyết, Huyết áp, Nhịp tim, SpO2, pH nước tiểu, pH nước bọt, Glucose, Glucose huyết, Đường huyết
  - Mục 5: Định danh mạch viết tay, Bảng Lục bộ (có thể kèm phần trong ngoặc)
  - Mục 6: (0) Ưu tiên cắt nguy cơ, (1)–(10) Định hướng & chỉ định điều trị
- Dòng bắt đầu bằng `YBS kết luận` hoặc `YBS nhận định`: giữ cách xử lý hiện nay.
- Đọc `lib/merge/viet-y-draft-sections.js` và `viet-y-draft-composer.js` để đối chiếu. Nếu code sinh thêm nhãn nào chưa có ở trên thì thêm vào và ghi trong báo cáo.
- Nhãn ngoài danh sách: giữ dòng, xử lý chữ giữ chỗ như Lỗi 3.

### Lỗi 3: thay chữ giữ chỗ giữa câu bằng `……`
- `Mạch: trái [BS điền], phải phù` in ra `Mạch: trái ……, phải phù`. Người đọc vẫn biết chỗ đó chưa điền.
- Dòng ở Lỗi 1 in ra `Phát hiện cao huyết áp 2019, thuốc đang dùng: ……`.
- Chỉ thay đúng các cụm mà `PLACEHOLDER_CORE_RE` nhận ra. `[không rõ]`, `[35,9?]` giữ nguyên và vẫn tô vàng.
- **Chỉ thay ở bước in cuối** (`textRuns`, `finalRuns`). Không thay trong `cleanFinalLine` hay `cleanLines`: mục 4a phải còn thấy `[chưa có]` để tách tay Trái và tay Phải.

### Lỗi 2: in đủ mọi dòng mạch
- Chỉ nhận là dòng mạch khi nhãn `Định danh mạch viết tay:` đứng đầu dòng (cho phép gạch đầu dòng và khoảng trắng phía trước).
- Dòng đầu tiên có mạch thật thì vào ô như hiện nay. Các dòng mạch thật còn lại in nguyên dòng, kèm nhãn, ở chỗ đang in ghi chú thêm của Mục 5.
- `không có` hoặc `—`: không đưa vào ô mạch, nhưng in nguyên dòng ở chỗ ghi chú thêm.
- Chỉ có chữ giữ chỗ thì bỏ. 8 ô chữ mẫu vẫn phải được xóa.

## Được sửa
- `lib/word-export/viet-y-inline-fill.js`, `lib/word-export/viet-y-tables-fill.js`.
- Mới: `test/t126b-khong-mat-chu.test.js`.
- `docs/nhat-ky.md`: thêm 1 gạch đầu dòng "Vòng 3" vào cuối mục T126 đã có.

Nếu `viet-y-inline-fill.js` sắp quá 200 dòng thì tách phần nhận chữ giữ chỗ sang `lib/word-export/viet-y-placeholder.js`.

## Không làm
- Không đổi chế độ `"draft"`: XML phải giống từng ký tự (test 1 và 1b của T126).
- Không sửa test đang có, `components/`, `lib/word-preview/`, `lib/merge/`, bộ đọc nháp, file mẫu `.docx`.
- Không nới bộ lọc định danh ở Mục 1 (`PII_LABEL_RE`).
- Không thêm thư viện.

## Test bắt buộc (dữ liệu giả, tệp mới)
Các ca 1 đến 6 chạy qua file `.docx` thật (`exportApprovedCaseDocx`).
1. Câu của Lỗi 1 ở Mục 2a, Mục 3 và Mục 6: còn "cao huyết áp 2019", có `……`, không còn `[BS điền]`.
2. `Ghi âm hội thoại: [chờ ghi âm]` và `(0) Ưu tiên cắt nguy cơ: [BS điền]` vẫn bị bỏ.
3. Hai dòng mạch thật: "phù hoạt" ở ô mạch, "trầm tế bên phải" ở dưới, mỗi ý in đúng một lần.
4. Dòng mạch đầu là `[BS điền]`, dòng hai là "trầm tế": "trầm tế" vào ô.
5. `Định danh mạch viết tay: không có`: ô mạch trống, chữ vẫn in ở dưới.
6. `Mạch: trái [BS điền], phải phù` in ra `Mạch: trái ……, phải phù`. `[không rõ]` và `[35,9?]` còn nguyên, vẫn tô vàng.
7. Huyết áp `T: 128/82 / P: [chưa có]`: 128/82 vào ô Trái, ô Phải giữ chỗ trống của mẫu, không có câu thừa ở dưới.
8. Nháp trống từ `composeVietYDraft`: không có `……` nào do code thêm vào so với mẫu, không có ngoặc vuông giữ chỗ.
9. Chữ có `&` và `<` ở Mục 2a và ở ô mạch: XML có `&amp;`, `&lt;`, không có `&` trần.

## Xong khi
- Mỗi ca 1, 3, 4, 5, 6 phải đỏ với code cũ và xanh với code mới.
- `npm run lint`, `npm test`, `npm run build` đạt.
- Mỗi tệp code và tệp test mới dưới 200 dòng, comment tiếng Việt ở chỗ quan trọng.

Chỉ chạy các lệnh được phép: `git status --short`, `git diff`, `git diff --stat`, `git log --oneline -5`, `git branch --show-current`, `npm run lint`, `npm test`, `npm run build`. Không commit, không push. Không gọi `codex_delegate`. Không đọc `.env*` và `node_modules`.

Báo cáo cuối bằng tiếng Việt: tệp đã sửa, kết quả lint, test, build, nhãn đã thêm ngoài danh sách (nếu có), việc chưa làm được.

---

# Vòng 2 (2/1/2027): làm tiếp trên phần sửa dở

Phần trên đã làm xong và đang nằm ở cây làm việc, chưa commit. **Giữ nguyên phần đó, chỉ sửa thêm các điểm dưới đây.** Chỗ nào khác phần trên thì theo phần này.

## A (nặng): ngoặc vuông có chữ thật bị xóa
- `Thuốc [BS điền: amlodipin 5mg] uống tối` đang in `Thuốc …… uống tối`. `Áp huyết: T: [BS điền: 128/82]` mất số. Dòng `[BS điền: cao huyết áp 2019]` mất cả dòng.
- Nguyên nhân: `PLACEHOLDER_TOKEN_RE` dùng `[^\]]*` nên nhận mọi chữ nằm sau `BS điền`.
- Sửa: chỉ nhận **đúng trọn** các cụm code sinh ra, không phân biệt hoa thường, cho phép thừa khoảng trắng:
  - `[trống]`, `(trống)`, `[chờ ghi âm]`
  - `[chưa có]`, `[chưa có trong nguồn]`, `[chưa có dữ liệu]`, `[chưa có thông tin]`, `[chưa có ý tóm tắt từ ghi âm/viết tay]`
  - `[BS điền]`, `[BS điền khi thăm khám]`, `[BS điền khi duyệt & xuất Word]`
  - `[BS đánh dấu trên mẫu Word / chưa có dữ liệu Stick]`
- Ngoặc có chữ khác thì là chữ thật: in nguyên cả ngoặc và **tô vàng**, ở cả ô bảng lẫn câu thường. Mục 4a có `T: [BS điền: 128/82]` thì số phải còn trong file, ở ô hoặc ở dòng dưới.

## B: `[BS xác nhận]`
- Cả dòng, hoặc cả ô, chỉ có `[BS xác nhận]`: coi là trống, bỏ như hiện nay.
- Đứng cạnh chữ thật (`36,5 [BS xác nhận]`): giữ nguyên và tô vàng, **không** đổi thành `……`. Đây là lời nhắc số chưa được xác nhận.

## C (nhẹ): `YBS kết luận tăng huyết áp độ 1: [BS điền]` bị bỏ cả dòng
- Chỉ bỏ khi phần trước dấu `:` hoặc `=` đúng trọn là `YBS kết luận` hoặc `YBS nhận định`. Có thêm chữ thì giữ dòng, in `……`.

## D: test
- Thêm vào `test/t126b-khong-mat-chu.test.js` các ca cho A (câu thường, ô mạch, 4a, cả dòng), B (cả hai trường hợp) và C. Các ca này phải đỏ với code hiện tại.
- Ca 8: so số lượng `……` bằng `assert.equal` thay cho `<=`.
- Ca 10 của `test/t126-word-chu-that.test.js` đã được người điều phối cập nhật. Không sửa tệp đó nữa.
- Nếu tệp test sắp quá 200 dòng thì đưa ca mới sang `test/t126c-ngoac-vuong-co-chu.test.js`.

## Được sửa ở vòng 2
`lib/word-export/viet-y-inline-fill.js`, `lib/word-export/viet-y-tables-fill.js`, `lib/word-export/viet-y-inline-vitals.js` (chỉ khi A cần), tách `lib/word-export/viet-y-placeholder.js` nếu cần, các tệp test mới nói trên, và dòng "Vòng 3" của T126 trong `docs/nhat-ky.md`. Không sửa `docs/README.md`, không đụng chế độ `"draft"`.

Xong khi `npm run lint`, `npm test`, `npm run build` đều đạt. Các quy định về lệnh được phép, không commit, không push, không đọc `.env*` như phần trên.
