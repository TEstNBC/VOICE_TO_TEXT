# T50b (vòng 2): dọn lại parsePiRows cho dễ đọc, KHÔNG đổi kết quả

Bản vừa rồi đúng nhưng `parsePiRows` trong `lib/word-export/viet-y-draft-parser.js` bị dồn nhiều lệnh vào một dòng rất dài, người sau không đọc nổi.

## Cần làm
- Chuyển phần tách đoạn theo từng kinh và đọc số trong đoạn sang file MỚI `lib/word-export/viet-y-pi-segments.js`. Hàm `parsePiRows` trong parser chỉ còn gọi file này và ghép kết quả.
- Mỗi lệnh một dòng, đặt tên hàm và biến rõ nghĩa, tách các biểu thức chính quy dài thành hằng số có tên, comment tiếng Việt cho từng bước (vì sao lọc nhãn kinh, vì sao dừng ở nhãn đầu).
- Mỗi file dưới 200 dòng và không có dòng nào dài quá 140 ký tự.
- Hành vi PHẢI y hệt bản hiện tại: mọi test hiện có (nhất là `test/viet-y-pi-thap-phan-nhieu-kinh.test.js`, `test/viet-y-song-dung-cot.test.js`, `test/word-preview-*.test.js`) đạt nguyên vẹn mà không sửa test nào. Tôi sẽ so sánh kết quả cũ và mới trên hàng nghìn dòng giả, một khác biệt là bị trả lại.

## Không được
Đổi `PI_MATCHERS` hay bất kỳ file nào ngoài hai file trên, sửa test, định dạng lại phần khác của parser, thêm thư viện, đọc `.env`.
