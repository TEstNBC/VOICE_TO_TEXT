# T40: báo "chưa đối chiếu" khi tệp đã đổi mà chưa đọc lại

## Vấn đề
Từ T37 và T39, ảnh không khớp lần đọc gần nhất thì không gửi đi đối chiếu, nhưng giao diện im lặng nên bác sĩ dễ tưởng là đã khớp.

## Sửa
- Hai hook OCR xuất `hasUnreadFile()`: có tệp đang chọn nhưng không khớp lần đọc gần nhất.
- `buildUnreadFileWarnings` tạo cảnh báo phía trình duyệt cho A2 (phiếu) và A3 (viết tay), chỉ khi nguồn đó có nội dung.
- Cảnh báo hiện ở khung "Đối chiếu ảnh:" có sẵn. Không đổi server.

## Nghiệm thu
Lint, test, build đạt. Test: `test/bao-chua-doi-chieu.test.js`.
