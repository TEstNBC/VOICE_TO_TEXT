# T87: test trực tiếp cho dựng đoạn văn và hình vẽ trong xem trước Word (chỉ thêm test, không đổi code)

## Vấn đề
`buildParagraph` (`lib/word-preview/docx-paragraph.js`) và `buildDrawing` (`lib/word-preview/docx-drawing.js`) dựng bản xem trước giống tệp Word mẫu cho bác sĩ nhưng chưa có test gọi thẳng. Chúng đọc các nút XML đã phân tích sẵn (xem cách gọi trong `lib/word-preview/docx-model.js` và test cũ `test/word-preview-model.test.js` để biết hình dạng nút và `ctx`).

## Việc cần làm: tạo 2 tệp test mới
Đọc kỹ nguồn và cách gọi; dữ liệu hoàn toàn giả (tự dựng nút XML nhỏ bằng object, không đọc tệp Word thật, không ghi đĩa).

1. `test/word-preview-paragraph.test.js` cho `buildParagraph`: đoạn chỉ có chữ; chạy chữ đậm/nghiêng/màu; xuống dòng và tab; liên kết (đường dẫn hợp lệ được giữ, đường dẫn nguy hiểm bị bỏ); căn lề, thụt dòng, khoảng cách; đoạn rỗng; nút thiếu thuộc tính.
2. `test/word-preview-drawing.test.js` cho `buildDrawing`: hình nhúng có kích thước (EMU ra px), vị trí so với `paraLeft`, hình thiếu kích thước hoặc thiếu ảnh nguồn (không được ném lỗi), nội dung `alt` không chèn được thẻ.

## Ràng buộc (AGENTS.md)
Chỉ dữ liệu giả. Không sửa code sản phẩm, không thêm thư viện, không `console.*`, không ghi đĩa. Chỉ tạo đúng các tệp test nêu trên; không sửa tệp nào khác (kể cả docs). `node:test` và `node:assert/strict`, comment tiếng Việt, mỗi tệp dưới 190 dòng. Nếu hàm hành xử khác điều bạn đoán, ghi test theo HÀNH VI THẬT và thêm 1 dòng comment "lưu ý" (đừng sửa hàm). Hàm cần tham số phụ thì đọc nơi gọi (ví dụ `lib/word-preview/docx-model.js` hoặc các tệp gần đó) để dựng đúng. Mỗi mẫu/nhánh quan trọng cần ít nhất một ca khớp và một ca không khớp; sau khi viết, tự thử sửa nguồn trong đầu: nếu đổi một ngưỡng/regex mà test vẫn đạt thì thêm ca.

## Tiêu chí nghiệm thu
`node --test` trên các tệp mới đạt; `npm run lint` đạt. Báo danh sách tệp, số ca, và hàm nào hành xử lạ.
