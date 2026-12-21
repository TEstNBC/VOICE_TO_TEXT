# Giao việc T27: điền trực tiếp vào form Word mẫu gốc Phòng khám Việt Y & chỉnh sửa trực quan trên mẫu trước khi duyệt tải xuống

Đọc `AGENTS.md` trước (tiếng Việt, chỉ dùng mã ca giả — cấm tên bệnh nhân thật, không lưu file `.docx` đã điền xuống đĩa, không thêm thư viện mới, mọi file `< 200` dòng).

## 1. Vấn đề cần khắc phục
1. **Sai mẫu Word xuất ra**: Ở T26, hệ thống dùng thư viện `docx` dựng một tài liệu mới từ đầu nên mất hoàn toàn form gốc của phòng khám (mất Logo Việt Y, watermark chìm *"Tinh hoa y việt"*, bố cục/màu chữ gốc Mục `1..12`, mã QR Zalo và footer gốc). Yêu cầu bắt buộc là **lấy chính tệp `.docx` mẫu gốc 9 trang của Phòng khám Việt Y** (`assets/templates/viet-y-benh-an-mau.docx`) và bơm dữ liệu nháp vào đúng từng bảng/đề mục của mẫu gốc ngay trên RAM (giống bản mẫu 14 trang người dùng gửi).
2. **Đúng mục đích luồng Gộp -> Chỉnh sửa trên mẫu Word -> Duyệt -> Tải xuống**: Sau khi gộp, bác sĩ cần nhìn thấy và **chỉnh sửa trực tiếp bản nháp ngay trên bố cục Tờ Mẫu Word Phòng khám Việt Y** trên màn hình web (hoặc chuyển qua chế độ văn bản thuần tùy ý), sau đó bấm **Duyệt** và **Tải file Word (.docx)** đã điền sẵn để mở trong Microsoft Word làm tiếp các bước chuyên môn (điền `YBS kết luận`, chọn/xóa toa Mục `7–12`, in ấn).

## 2. Thiết kế đã chốt

### 2.1 Bơm dữ liệu trực tiếp vào `assets/templates/viet-y-benh-an-mau.docx` trên RAM (`lib/word-export/*`)
- **Không cài thêm thư viện**: Dùng `node:zlib` (`inflateRawSync` / `deflateRawSync`) + `CRC32` thuần JS trong `lib/word-export/ooxml-zip.js` để đọc mẫu gốc vào bộ đệm RAM một lần, giữ nguyên 100% 33 thành phần tĩnh (Logo `image1.jpeg`, Watermark `image2.png`, QR Zalo `image3.png`, `header1..3.xml`, `footer1.xml`, `styles.xml`...) và chỉ cập nhật `word/document.xml` trên RAM.
- **Điền đúng 4 bảng gốc & các điểm neo `w14:paraId` của mẫu**:
  - **Bảng 1 (`1/ Thông tin cá nhân`)**: Điền Ngày khám, **Mã ca & Mã hồ sơ ẩn danh** (vào ô định danh theo đúng luật `AGENTS.md`), Giới tính, Năm sinh, Tuổi, Thể trọng kèm BMI, Chiều cao.
  - **Bảng 2 (`4d Nhiệt Lưu chuẩn`)**: Điền 3 ô nhiệt độ (`33254030`, `13118918`, `3970DBBA`), tô nền hồng `#FBE4E4` nếu ngoài khoảng chuẩn, nối ghi chú `NHÁP:` vào cột `YBS Nhận xét` mà vẫn giữ chữ gợi ý xanh lá gốc.
  - **Bảng 3 (`4e Bảng PI 8 kinh × 5 cột`)**: Điền 40 ô số liệu (`Phổi` → `Mật`), tự động tô nền hồng `#FBE4E4` cho các ô `PI(T)`/`PI(P)` ngoài ngưỡng `Tay (>3,5 - <9)` hoặc `Chân (>2,5 - <7)`; ô trống ghi `[trống]` tô nền vàng.
  - **Bảng 4 (`5/ Lục bộ mạch lý`)**: Điền định danh mạch viết tay vào 2 ô `Lục bộ` (`5710399F`, `47A2CC59`), giữ nguyên các ô Tả/Hữu tam chẩn, thốn, quan, xích cho bác sĩ.
  - **Khung xanh dương nhạt `BẢN NHÁP`** (`#EEF3FB`, viền trái `#1F3A93`, chữ `#1F3A93`, font `Times New Roman`, `<w:highlight w:val="yellow"/>` cho `[... ?]` / `[không rõ]` / `[chờ ghi âm]` / `[chưa có...]` / `[BS ...]`) chèn ngay sau các đoạn neo `w14:paraId` ở đầu trang, Mục `2a, 2b, 2c`, Mục `3` (kèm bảng Top 10 chỉ số lệch mạnh nhất), Mục `4a, 4b, 4c, 4d, 4e, 4f, 4g`, Mục `5` và Mục `6`.
  - **Giữ nguyên 100% không sửa một chữ nào** phần Mục `7/` → `12/`, QR Zalo và *Tham khảo Dinh dưỡng "Cá Đồng"* gốc của mẫu phòng khám.
  - **Cuối tài liệu (trước `<w:sectPr>`)**: Chèn khung xác nhận bác sĩ rà soát (`WORD_EXPORT_DISCLAIMER`), **PHỤ LỤC A** (bảng chỗ chữ viết tay chưa chắc) và **PHỤ LỤC B** (bảng toàn bộ chỉ số xét nghiệm/thẻ máy xếp theo `% mức lệch` giảm dần, tô hồng `#FBE4E4` Cao / xanh `#E8F1FA` Thấp).
- Xóa các tệp sinh văn bản giả lập cũ không còn dùng trong `lib/word-export/`.

### 2.2 Tờ Mẫu Word Việt Y chỉnh sửa trực tiếp trên Web & Luồng Duyệt -> Tải xuống (`components/doctor/*`)
- Tạo giao diện **Tờ Mẫu Bệnh Án Việt Y trực quan** ngay trong khu vực Bản nháp & Duyệt (`components/doctor/viet-y-word-sheet.js`, `components/doctor/viet-y-word-tables.js`, helper đồng bộ `lib/merge/viet-y-editor-sync.js`):
  - Mặc định khi đã có bản nháp, hiển thị ngay **Tờ Mẫu Word Phòng khám Việt Y** (có nút chuyển nhanh `Tờ mẫu Word Việt Y` ↔ `Văn bản thuần`) tương thích màn hình từ `360px`.
  - Bác sĩ chỉnh sửa trực tiếp nội dung các khung xanh `BẢN NHÁP` (Mục `1`, `2a`, `2b`, `2c`, `4a..4g`, `5`, `6(0)`) ngay trên tờ mẫu Word; khi đang chờ duyệt/đã duyệt thì tự khóa `readOnly`.
  - Cập nhật `ReviewPanel` rõ đúng mục đích: **Bước 1** Gộp & chỉnh sửa trên tờ mẫu Word → **Bước 2** Duyệt xác nhận bản nháp → **Bước 3** Tải file Word Phòng khám Việt Y (`.docx`) để bác sĩ mở Microsoft Word làm tiếp các bước điều trị/in ấn.

## 3. Tiêu chí nghiệm thu
1. Tệp `.docx` xuất ra giữ nguyên đầy đủ 34 thành phần mẫu gốc (Logo `word/media/image1.jpeg`, Watermark `word/media/image2.png`, QR Zalo `word/media/image3.png`, `word/footer1.xml`, toàn bộ Mục `1..12` gốc) kèm dữ liệu nháp điền đúng ô/khung xanh/highlight vàng/tô đỏ PI và Phụ lục A & B.
2. Toàn bộ 15 test bảo mật trong `test/word-export.test.js`, `test/e2e-flow-audit.test.js` và test mới cho T27 đều PASS 100%; `npm run lint`, `npm test`, `npm run build` đạt; mọi file `.js`/`.md` mới hoặc sửa `< 200` dòng.
