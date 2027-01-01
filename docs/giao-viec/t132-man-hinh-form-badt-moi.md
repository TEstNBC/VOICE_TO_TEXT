# T132: tờ Word trên màn hình dùng form BADT mới

Nhánh tạo từ nhánh T131. Đọc `AGENTS.md`, `docs/02-ky-thuat/anh-xa-form-badt.md`. Chỉ dữ liệu giả. Không đọc `node_modules`, không thêm thư viện.

**Chưa gỡ form cũ.** Người dùng muốn xem form mới bằng mắt trước. Không xoá, không sửa hành vi của `viet-y-benh-an-mau.docx`, `docx-builder.js`, `viet-y-*-fill.js`, `viet-y-inline-*.js`, `edit-regions.js`, `measure-*.js` và test của chúng. Chỉ được thêm `export` để dùng lại.

## Việc

1. `lib/word-preview/template-parts.js`: thêm `getBadtTemplateParts()`, đọc mẫu qua hàm đọc tệp của `badt-docx-builder.js` (thêm `export` cho hàm đó), cache riêng. `getTemplateParts()` giữ nguyên. `app/api/mau-word/route.js` chuyển sang hàm mới; `next.config.mjs` cho `/api/mau-word` thêm mẫu mới.
2. `fillBadtTemplateXml(xml, data, { mode = "final" })`. `final` giữ nguyên từng ký tự so với T131. `draft` dùng cho màn hình:
   - Dòng số đo ở 4.1 và B.V.1, giới, tuổi, B.VI "(0) BN ..." điền như `final`.
   - Các mục chữ không in thẳng vào form mà nằm trong khung `draftBox` ở đúng neo (bảng dưới), giữ nhãn `[Nguồn: ...]`.
   - Khung viết bằng `draftBox` có sẵn, không đổi màu hay cách vẽ.
3. Tệp mới `lib/word-preview/badt-edit-regions.js`: export `attachBadtEditRegions(blocks, mergedDraft)`, trả cùng dạng khối `draft` như `attachEditRegions`, dùng lại các hàm nhỏ của tệp đó. Nhận khung theo VỊ TRÍ neo, không dò theo chữ. Giữ các luật cũ: nháp thiếu tiêu đề mục thì khung chỉ xem; 4f và 4g tách hai khung; Phụ lục A chỉ xem; câu ký xác nhận đổi thành `PREVIEW_DISCLAIMER`.
4. `components/doctor/word-paper-model.js` dùng hai hàm mới. Form mới không có ô bảng số đo, nên 4d và 4e sửa qua khung của cả mục; khối "Số đo" (T127, nếu có trên nhánh) không được hỏng.

## Neo của khung

| Khóa ô | Neo | Vị trí |
| --- | --- | --- |
| sec1 | `76CA717E` (II. Quản lý người bệnh) | trước |
| sec2a, rồi sec2b | `0676DC9A` (II. Bệnh sử) | trước |
| sec2c | `18F9BBAA` (III. Tiền sử) | trước |
| sec4f, rồi sec4fg | `17FCC876` (2. Gia đình) | trước |
| sec4a | `7E594522` (Thể trọng) | trước |
| sec4c | `41BE27C1` (Glucose) | sau |
| sec4d | `37080170` (Nhiệt lưu) | sau |
| sec4e | `3683E066` (4.2 Khám bộ phận) | trước |
| sec3 | `63403DEE` (2. Hình ảnh học) | trước |
| sec5 | `4A8FE6F9` (V. Tóm tắt tứ chẩn) | trước |
| sec4b | `5A48A45C` (b) | sau |
| sec6 | `79BD1DF8` (VII. Chẩn đoán) | trước |

Nhiều khung cạnh cùng một neo phải giữ đúng thứ tự. Đoạn chữ do code chèn cho số đo (dòng PI, chữ YBS) không được bị gom nhầm vào khung.

## Test: `test/t132-man-hinh-form-badt.test.js`

1. Mỗi khóa ô có đúng một khung, nằm giữa đúng hai tiêu đề của form. Nháp trống vẫn có đủ khung để bấm vào.
2. Sửa từng khung bằng `writeDraftBlock` rồi dựng lại: chữ mới hiện trong khung đó, các khung khác không đổi, và có trong file tải về (`fillBadtTemplateXml` final).
3. Bác sĩ gõ "BẢN NHÁP · MỤC 2b" trong ô khác: không gom nhầm.
4. `final` cho XML giống hệt trước T132 (so hash với kết quả chụp từ code T131, ghi cứng vào test).
5. Nháp thiếu tiêu đề mục: khung chỉ xem, không ném lỗi.
6. Số ở 4.1 và B.V.1 trên màn hình bằng số trong file tải về.

Test cũ chờ chữ form cũ qua `buildPaperModel` hoặc `/api/mau-word` thì sửa theo form mới, kể tên trong báo cáo. Không xoá test. Mỗi tệp dưới 200 dòng, comment tiếng Việt.

Xong khi lint, test đạt. Không chạy `npm run build` (Claude tự build), không sửa `docs/README.md`.
