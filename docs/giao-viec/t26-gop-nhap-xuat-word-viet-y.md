# Giao việc T26: gộp bản nháp & xuất file Word (.docx) đúng mẫu Bệnh án Phòng khám Việt Y

Đọc `AGENTS.md` trước (tiếng Việt, chỉ dùng mã ca giả — cấm tên bệnh nhân thật, không tự chẩn đoán/kê đơn, không lưu file `.docx` xuống đĩa, không thêm thư viện, mọi file `< 200` dòng).

## 1. Vấn đề
Bản nháp ở khung *"Gộp thành bản nháp hồ sơ"* và tệp `.docx` xuất từ `/api/xuat-word` hiện mới dùng bố cục 4 mục chung của mẫu demo cũ (*Phòng khám An Tâm*), chưa đặt dữ liệu vào đúng từng đề mục `1/` → `12/` + `Phụ lục A & B` của mẫu Word chính thức **"BỆNH ÁN VÀ HƯỚNG DẪN ĐIỀU TRỊ — CÔNG TY CỔ PHẦN ĐẦU TƯ VIỆT Y / PHÒNG KHÁM VIỆT Y"**.

## 2. Thiết kế đã chốt (người dùng đã duyệt)

### 2.1 Khung Gộp bản nháp gợi ý (`lib/merge/*`)
- Giữ nguyên 100% lớp hậu kiểm bảo mật `lib/merge/pii-and-rx-guard.js` và `lib/merge/bullet-sanitizer.js` (không làm gãy 46 unit test bảo mật cũ).
- Thêm các module `< 180` dòng (`viet-y-extractor.js`, `viet-y-draft-composer.js`) lắp các ý đã hậu kiểm có nhãn `[Nguồn: ghi âm | viết tay | xét nghiệm | bác sĩ]` vào đúng khung đề mục mẫu Word Việt Y:
  - `1/ THÔNG TIN CÁ NHÂN`: Ngày khám, **Mã ca & Mã hồ sơ** (ẩn danh tuyệt đối theo `AGENTS.md`, không dùng tên thật/địa chỉ/SĐT/email), Giới tính, Năm sinh/Tuổi, Thể trọng, Chiều cao, tự tính BMI; thiếu ghi `[chưa có trong nguồn]`.
  - `2/ HIỆN TRẠNG BỆNH CHỨNG & XÉT CHẨN`: `(a)` Nguyên nhân đến khám (chưa ghi âm thì nhắc `[chờ ghi âm]`), `(b)` Đề nghị BN / Quý BN quan tâm, `(c)` Bảng Stick `(1)–(56)`.
  - `3/ HIỆN TRẠNG TỪ XÉT NGHIỆM / THẺ MÁY PHÂN TÍCH`: Thống kê số chỉ số bất thường, ghi chú miễn trừ nếu là Thẻ máy phân tích, liệt kê nhóm lệch mạnh nhất lên đầu.
  - `4/ TỔNG HỢP HIỆN TRẠNG SỨC KHỎE (BỘ TỨ CHUẨN VIỆT Y)`: `(a)` Áp huyết T/P – Nhịp tim – SpO2; `(b)` pH nước tiểu/nước bọt; `(c)` Glucose huyết (cảnh báo nếu đo *sau ăn* thay vì *khi đói*); `(d)` Nhiệt lưu chuẩn 3 vùng (Trán, Tay, Chân); `(e)` Lưu lượng thẩm thấu máu nuôi tế bào PI 8 kinh (đánh dấu ô ngoài chuẩn `Tay >3,5–<9`, `Chân >2,5–<7`); `(f)` Tiêm chủng/F0; `(g)` Tiền sử & ưu tiên cắt nguy cơ. Mọi dòng `YBS kết luận` để `[BS điền]`.
  - `5/ NỘI NĂNG SINH HỌC — MẠCH LÝ`: Chép định danh mạch viết tay (ví dụ `phù hoạt sác`) và ký hiệu Trái/Phải; không tự suy diễn từng ô Lục bộ.
  - `6/ ĐỊNH HƯỚNG ĐIỀU TRỊ`: Chỉ chép mục `(0)` ưu tiên cắt nguy cơ viết tay nếu có; `(1)–(10)` để `[BS điền]`.
  - `PHỤ LỤC A — CHỖ CHỮ VIẾT TAY CHƯA CHẮC (BS XEM LẠI)`: Gom mọi cụm `[... ?]` / `[không rõ]` từ `extractUncertainOcrItems`.

### 2.2 Xuất Word `.docx` trên RAM (`lib/word-export/*`, quyết định A1 đã chốt)
- Tách thành các module nhỏ `< 180` dòng/file (`xml-sanitizer.js`, `viet-y-draft-parser.js`, `docx-primitives.js`, `sections-1-to-3.js`, `section-4-bo-tu-chuan.js`, `sections-5-to-6.js`, `standard-guidance-7-to-12.js`, `appendices-a-b.js`).
- Định dạng trực quan theo mẫu 14 trang:
  - Header **CÔNG TY CỔ PHẦN ĐẦU TƯ VIỆT Y — PHÒNG KHÁM VIỆT Y** + hộp cảnh báo đầu trang; dữ liệu AI điền đặt trong **khung xanh dương nhạt (`#EBF3FF`)**; các cụm `[... ?]`, `[không rõ]`, `[chờ ghi âm]`, `[chưa có...]`, `[BS điền]` được **tô nền vàng**.
  - Bảng Mục 1 ẩn danh theo Mã ca; Mục 3 hiện Top 10 chỉ số lệch mạnh nhất; **Bảng Nhiệt 3 vùng (`4d`)** và **Bảng PI 8 kinh × 5 cột (`4e`) tự tô đỏ (`#FADBD8`) ô ngoài ngưỡng**; **Bảng Lục bộ mạch lý (`5/`)**.
  - **Giữ đầy đủ khung văn bản hướng dẫn mẫu chuẩn Mục `7/` → `12/` và Tham khảo Dinh dưỡng "Cá Đồng" của Phòng khám Việt Y** (để bác sĩ mở Word chỉ việc xóa toa không dùng và điền ngày tái khám, không phải gõ lại; AI không tự chọn toa cho bệnh nhân).
  - Cuối tài liệu có khung xác nhận ký duyệt của bác sĩ phiên hiện tại, **Phụ lục A** (bảng các chỗ viết tay chưa chắc) và **Phụ lục B** (bảng đầy đủ toàn bộ chỉ số xét nghiệm/thẻ máy xếp theo `% mức lệch` giảm dần, tô hồng `Cao` / xanh `Thấp`).
- Bảo toàn 100% tương thích ngược với các assertion trong `test/word-export.test.js` và `test/e2e-flow-audit.test.js` (không in chữ `"Thấp"` khi `lowCount === 0`, giữ thông báo khi không đính kèm xét nghiệm và giữ `WORD_EXPORT_DISCLAIMER`).

## 3. Kiểm thử & Tiêu chí nghiệm thu
1. Tách `lib/sample-cases.js` (đang 219 dòng) thành `< 160` dòng/file và bổ sung mẫu dữ liệu Bộ tứ chuẩn giả lập không chứa PII.
2. Thêm bộ test mới cho Composer Việt Y & XML `.docx` Việt Y (kiểm tra khung xanh, tô đỏ PI ngoài chuẩn, highlight vàng `[... ?]`, Mục `7..12`, Phụ lục A & B, 0 PII, 0 tự kê đơn).
3. Toàn bộ test cũ + mới, `npm run lint`, `npm test`, `npm run build` đều PASS 100%; mọi file mới/sửa `< 200` dòng.
