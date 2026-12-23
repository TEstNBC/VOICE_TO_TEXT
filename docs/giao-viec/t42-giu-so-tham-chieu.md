# T42: giữ số tham chiếu để so sánh, không lấy làm số đo

## Quyết định của người dùng (23/12/2026)
Không bỏ số tham chiếu; giữ nguyên để bác sĩ so sánh.

## Lỗi
`Tay trái: 126/78 (tham chiếu)` rồi `Tay trái: 115/74 mmHg` → bản nháp ghi 126/78 là số đo và mất 115/74. Nhịp tim, SpO2, pH, glucose, nhiệt lưu cũng vậy.

## Cách làm (bản thứ ba, đã chốt)
Hai bản đầu xoá số tham chiếu khỏi văn bản rồi đọc lại; nhãn còn trơ dính nhầm số khác (đổi bên T/P, mất số đo) nên bỏ. Bản chốt không xoá gì, chỉ khi có nhãn mới đọc 4a–4d ba lần bằng đúng bộ đọc cũ:
- M0: văn bản gốc.
- M1: văn bản gốc nhưng đổi chữ số của các số có nhãn.
- M2: bỏ nguyên dòng có số tham chiếu.
- Gộp từng ô: M0 = M1 thì giữ M0; khác nhau nghĩa là giá trị đến từ số tham chiếu, dùng M2.

File: `viet-y-labeled-reference.js` (nhận nhãn, tạo M1/M2, dòng tham chiếu), `viet-y-labeled-reference-value.js` (mẫu số), `viet-y-measured-merge.js` (gộp). Mục 4a–4d thêm dòng `Tham chiếu ghi trong nguồn (để so sánh, không phải số đo): ...`.

## Đánh đổi đã chấp nhận
Số đo thật nằm cùng dòng với số tham chiếu mà bộ đọc cũ không đọc ra thì để trống cho bác sĩ điền. Trống an toàn hơn ghi sai.

## Không được
- Coi "(BT)", "(bình thường)", "(viết tay)", "(sau ăn)" là nhãn tham chiếu.
- Đổi bản nháp khi nguồn không có nhãn.

## Để lại cho T43
Nhãn đứng trước số; các dạng nhãn và đơn vị chưa nhận (`℃`, `mmol/lít`, `(tham chiếu WHO)`, có dấu câu chen giữa); dạng `±`; hiện tham chiếu nhiệt lưu trong bảng màn hình và Word.

## Nghiệm thu
Test `test/viet-y-giu-so-tham-chieu*.test.js`. Lint, test, build đạt.
