# T110: test trực tiếp cho `lib/word-preview/docx-styles.js` và `docx-table.js`

## Vấn đề
Hai module của bản xem trước Word chưa có test trực tiếp (chỉ chạy gián tiếp), nên đổi hành vi dễ không ai biết. Đã có test mẫu cho cùng thư mục: `test/word-preview-*.test.js` (đọc để theo phong cách và cách dựng dữ liệu OOXML giả).

## Việc cần làm
Đọc kỹ `lib/word-preview/docx-styles.js` và `lib/word-preview/docx-table.js` (cùng các module nó import). Tạo đúng 2 tệp test mới: `test/word-preview-docx-styles.test.js` và `test/word-preview-docx-table.test.js`, kiểm từng hàm export: đầu vào hợp lệ, thiếu/rỗng/null, giá trị biên, thuộc tính bị thiếu/kế thừa, và kết quả không rò chữ ngoài phạm vi. Dùng chuỗi XML giả ngắn.

## Ràng buộc (AGENTS.md)
Chỉ dữ liệu giả (mã ca CA-001...), không tên bệnh nhân. KHÔNG sửa code sản phẩm: CHỈ tạo các tệp test mới nêu trong brief. Dùng `node:test` + `node:assert/strict`, comment tiếng Việt, mỗi tệp test dưới 200 dòng, không thêm thư viện, không `console.*`. Test phải CHẶT: mỗi test phải đỏ nếu ai đó đổi hành vi (đọc code kỹ, thử chạy thật trước khi chốt kỳ vọng; chỉ khẳng định hành vi code THỰC SỰ có, đừng đoán; nếu thấy một hành vi trông như lỗi thì đừng khóa nó bằng test, hãy ghi vào báo cáo). Không sửa docs/ ngoài brief này, không sửa test cũ.

## Tiêu chí nghiệm thu
Chạy và báo kết quả: `npx eslint <các tệp test>`, `node --test <các tệp test>`. Báo danh sách tệp, số test, điều chưa chắc.
