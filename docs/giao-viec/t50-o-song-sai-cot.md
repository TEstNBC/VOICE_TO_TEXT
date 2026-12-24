# T50a: chữ "Sóng" bị in nhầm sang cột PR(T) trong file Word

## Lỗi
`lib/merge/viet-y-draft-composer.js` (khoảng dòng 117) bỏ cả hai ô PR khi không có PR, chỉ còn `... | Sóng: x`.
`lib/word-export/viet-y-draft-parser.js` (hàm `parsePiRows`) xếp ô theo THỨ TỰ, nên "Sóng: x" rơi vào cột PR(T), cột Sóng trống.

## Cần sửa
- Trong `parsePiRows`, ô có nhãn (PI(T), PI(P), PR(T), PR(P), Sóng) phải vào đúng cột theo nhãn. Ô không có nhãn giữ cách xếp theo thứ tự như cũ.
- Cột thiếu vẫn là "[trống]". Không tự điền số.
- Chỉ sửa file parser và thêm test `test/viet-y-song-dung-cot.test.js` (dùng dữ liệu giả): thiếu PR có Sóng; thiếu một PR; đủ cả năm ô; dòng bác sĩ gõ tay không có nhãn.

## Không được
Đổi file khác, định dạng lại code cũ, thêm thư viện, đọc file .env.
