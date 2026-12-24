# T50b: số PI bị cắt phần thập phân và bị gán nhầm giữa các kinh khi ra file Word

Làm SAU khi T50a (`t50-o-song-sai-cot`, cùng sửa `parsePiRows`) đã merge vào `main`; nếu chưa merge thì dừng và báo lại, không tự gộp.

## Lỗi (dữ liệu giả, mục 4e, bảng PI 8 kinh)
Hàm `parsePiRows` trong `lib/word-export/viet-y-draft-parser.js`:
1. Dòng không có dấu `|`: `Phổi: PI(T): 4,2; PI(P): 5,1` ra `4` và `5` vì biểu thức dừng ở dấu phẩy.
2. Một dòng ghi nhiều kinh, không có `|`: `Phổi: PI(T): 4,2; PI(P): 5,1; Đại tràng: PI(T): 3,2; PI(P): 6,5` thì hàng Đại tràng nhận số của Phổi. Đảo thứ tự hai kinh cũng sai.
3. `Phổi T: 2,2 | P: 5,8; Đại tràng T: 3,2 | P: 6,5`: hàng Đại tràng nhận 2,2.
4. Số chưa chắc `PI(T): 4,2?` phải giữ nguyên `4,2?`.

## Cần sửa
- Mỗi kinh chỉ nhận số nằm trong đoạn của chính nó (từ tên kinh đó tới tên kinh kế tiếp hoặc hết dòng). Không có đoạn riêng thì để `[trống]`, không đoán, không lấy số của kinh khác.
- Giữ đủ phần thập phân (dấu `,` hoặc `.`) và dấu `?`.
- Giữ nguyên hành vi hiện có: dòng có `|` theo cột, nhãn cột đúng như T50a, ô không nhãn xếp theo thứ tự.
- Chỉ sửa `lib/word-export/viet-y-draft-parser.js` và thêm `test/viet-y-pi-thap-phan-nhieu-kinh.test.js` (dữ liệu giả): 4 trường hợp trên, đảo thứ tự kinh, ba kinh trong một dòng, kinh có tên giống nhau một phần (Tâm bào / Cơ tim), và toàn bộ test cũ vẫn đạt.

## Không được
Sửa file khác, định dạng lại code cũ, thêm thư viện, đọc `.env`, đụng `lib/word-preview/**`.
