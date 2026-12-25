# T53: phụ lục "chưa chắc" không hiện tên người

## Lỗi
Dòng viết tay `Chị Lan: [12?]` hoặc `BN Trần Văn Bình: [12?]` cho nhãn là tên người. Nhãn này hiện ở màn hình, bản nháp và phụ lục file Word. Dự án cấm dùng tên bệnh nhân.

## Cần làm
- `lib/ocr/uncertain-markers.js` (`extractLineLabel`): nhãn đầu dòng chỉ được dùng khi là nhãn ĐÃ BIẾT (danh sách cho phép, để ở `lib/ocr/uncertain-label.js` hoặc tệp mới). Chữ lạ thì trả rỗng để thành `Dòng N`.
- Danh sách phải gồm các nhãn thật của phiếu (tìm trong prompt OCR, dữ liệu mẫu, test hiện có): lý do khám, tiền sử, triệu chứng, lưỡi, sóng, ghi chú, tên xét nghiệm...
- Không dùng cách chặn theo họ tên hay chữ viết hoa: danh sách chặn luôn sót.

## Nghiệm thu
- Tên người ở mọi kiểu (có/không BN, chị, viết thường, không dấu, kèm nhãn thật như `Lan nhịp tim: [84?]`) không có trong nhãn, nháp, file Word.
- Nhãn thật đang hiện đúng thì vẫn hiện. Test cũ đạt; nếu buộc sửa test cũ thì nêu lý do.
- Chỉ dữ liệu giả. Tệp dưới 200 dòng. Lint, test đạt.
