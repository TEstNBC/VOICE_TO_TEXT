# T131: file Word tải về dùng form BADT mới

Đọc `AGENTS.md` và `docs/02-ky-thuat/anh-xa-form-badt.md` (bảng ánh xạ là yêu cầu bắt buộc). Chỉ dữ liệu giả. Không đọc `node_modules`.

## Việc

1. Tệp mới `lib/word-export/badt-docx-builder.js`: export `BADT_TEMPLATE_RELATIVE_PATH` và `buildBadtDocxBuffer(data)`. Làm y như `docx-builder.js` (đọc mẫu một lần vào RAM, không ghi đĩa) nhưng đọc `viet-y-badt-chuan.docx`. Đường dẫn trong `path.join` viết thẳng bằng chuỗi cố định.
2. Tệp mới `lib/word-export/badt-fill.js` (và `badt-vitals.js`, `badt-history.js` nếu cần): hàm thuần `fillBadtTemplateXml(templateXml, data)`. `data` là kết quả `prepareWordTemplateData`.
3. `lib/word-export/export-service.js` gọi `buildBadtDocxBuffer`. `next.config.mjs`: thêm mẫu mới cho `/api/xuat-word`, giữ mẫu cũ cho `/api/mau-word`.
4. KHÔNG sửa `docx-builder.js`, `viet-y-*-fill.js`, `viet-y-inline-*.js`, `lib/word-preview/**`, `components/**`: màn hình còn dùng form cũ, T132 mới đổi. Được thêm `export` cho hàm có sẵn để dùng lại.

Mỗi tệp dưới 200 dòng, comment tiếng Việt ở chỗ quan trọng. Dùng lại `ooxml-edit.js`, `ooxml-xml.js`, `cleanLines`, `isBlankLine`, `cleanFinalLine`, `textRuns`, `toParas`, `section3LabBlock`, `closingBlock`.

## Neo (w14:paraId trong form mới)

- Đầu trang: `68522C01`. I: ngày sinh/tuổi `1F150B82`, giới `056743BC`, nghề `659E3E0A`. Vào viện `4F70EB27`.
- A.I nội dung `38393A1B` (đoạn trống ngay dưới tiêu đề). A.II tiêu đề `0676DC9A` (chèn sau). A.III mô tả `272EA8A5`, dòng chấm kế `44089304`.
- 4.1: tỉnh `378686CF`, huyết áp `348DA4CF`, nhịp tim `38F876DC`, SpO2 `7C525A25`, thể trọng `7E594522`, glucose `41BE27C1`, nhiệt lưu `37080170`, PI `492BF5DC`.
- A.V.1 `0DD5EF0B` (chèn sau). Mạch chẩn `0FB99F1E` (chèn sau).
- B.V.1: (a) `4F390A30`, (b) `5A48A45C`, (c) `2FD63DDB`, (d) `490FCBA1`. B.V.2 `7E03CDDB`, B.V.3 `72FD39C0`, B.V.4 `779D69DE`. B.VI `4D98CB53`.

## Cách ghi

- Chữ điền: Times New Roman, cỡ theo đoạn neo, màu đen. **Số đo của bệnh nhân in đậm**, chữ khác thường.
- `+ Huyết áp: T **118/76** – P **120/78** mmHg`; `+ Nhịp tim: T **72** – P **74** lần/phút`; `+ SpO2: **98**%`. Một tay có số thì tay kia `……`. Số không ghi rõ tay thì ghi chung, không đoán tay. Nhịp thở: để nguyên.
- `+ Thể trọng: **52** kg – Chiều cao: **1,58 m**`. Không có số thì giữ nguyên đoạn mẫu. Không tự tính thừa/thiếu cân.
- Glucose: giữ đơn vị gốc, không quy đổi, kèm thời điểm đo nếu nguồn có. Nhiều giá trị thì in hết.
- Nhiệt lưu 4.1: `trán **36,7**°C; lòng bàn tay **36,2**°C; lòng bàn chân **35,9**°C`. Không in khoảng chuẩn, không nhận xét.
- PI 4.1: dưới dòng `- PI: (PI trái/phải – PR trái/phải)` thêm hai dòng `+ Tay (chuẩn PI > 3,5 – < 9): Phổi 4,2/4,5 – PR 70/72; Tâm bào …` và `+ Chân (chuẩn PI > 2,5 – < 7): …`. Kinh không có số thì `……`. Có ghi sóng thì thêm `– sóng: …`. Không có kinh nào thì giữ nguyên đoạn mẫu.
- A.V.1: bảng `section3LabBlock(data)` sau `sec3Notes`; không có chỉ số thì không chèn câu nào. B.V.2: một dòng chỉ gồm chỉ số có cờ cao hoặc thấp do server tính, dạng `Tên giá trị đơn vị (cao; tham chiếu)`.
- B.V.1 (a)–(d): dựng lại đoạn theo câu của form, giữ nguyên lời form ngoài chỗ số. Phải làm đủ bảng "Chữ in sẵn trong form có thể thành thông tin sai" trong tài liệu ánh xạ.
- Mục không có dữ liệu: giữ nguyên đoạn của form. Không bao giờ tự ghi "Chưa ghi nhận bất thường", chẩn đoán, tiên lượng, toa.
- Cuối tài liệu: `closingBlock(data)` trước `w:sectPr` cuối. Ô chữ ký để trống.

## Không được mất chữ

Mọi dòng thật trong nháp đã duyệt phải có trong file, kể cả dòng "YBS kết luận" có chữ bác sĩ (in ngay dưới dòng số đo tương ứng ở 4.1, riêng pH in dưới B.V.1 (b)), giá trị lạ không tách được, tham chiếu nhiệt, `[35,9?]`, `[không rõ]` (tô vàng). Trừ dòng có nhãn họ tên, SĐT, địa chỉ, email, CCCD: bỏ, dùng lại luật của `viet-y-inline-fill.js`. Dòng mục 1 không có ô (phiên khám...) in sau `0C2A34BE`, cùng ô. Nháp tự do kiểu cũ vào hết A.I/A.II.

## Test

Tệp mới `test/t131-form-badt-moi.test.js`, dựng nháp bằng `composeVietYDraft` hoặc chuỗi giả mã ca `CA-001`:
1. Mỗi dòng của bảng ánh xạ vào đúng đoạn (tìm theo vị trí giữa hai tiêu đề, không chỉ `includes`).
2. Nháp trống số đo: không còn `=98`, không có `Nhiệt Lưu không chuẩn :` đứng một mình, không có "Chưa ghi nhận bất thường".
3. Ca nữ: B.VI ghi "BN nữ", đúng tuổi; không còn `xx tuổi`.
4. Không mất chữ: YBS kết luận có chữ, hai số một tay, số không rõ tay, `[35,9?]`.
5. Không có họ tên/SĐT, `[Nguồn:`, `BẢN NHÁP`.
6. Chẩn đoán I.III, A.VI, B.VII và toàn bộ phần C giống hệt form trống.
7. File mở được: zip hợp lệ, XML cân thẻ, mọi tệp khác của mẫu giữ nguyên byte.

Test cũ: chỉ sửa test đi qua `exportApprovedCaseDocx` mà đang chờ chữ của form cũ. Test gọi thẳng `buildMedicalRecordDocxBuffer` giữ nguyên. Không xoá test nào. Sửa test nào phải kể tên trong báo cáo.

Xong khi lint, test, build đạt.
