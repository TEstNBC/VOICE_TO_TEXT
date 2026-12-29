# T113: test trực tiếp cho `measure-rows.js`, `docx-para-style.js` và các hàm phụ của `docx-xml.js`

## Vấn đề
Bản xem trước Word còn các hàm chưa có test trực tiếp: `lib/word-preview/measure-rows.js` (NO_PI_LINE, rowsOf, blankLine, isNoPiLine, claimedRows, parseRow, readBlockLines), `lib/word-preview/docx-para-style.js` (readBorder, mergeParaProps) và `lib/word-preview/docx-xml.js` (attr, numAttr, findDeep, unwrap). Test mẫu cùng thư mục: `test/word-preview-*.test.js` (đọc để theo phong cách).

## Việc cần làm
Đọc kỹ các module và test cũ. Tạo đúng 2 tệp test mới: `test/word-preview-measure-rows.test.js` và `test/word-preview-para-style-xml.test.js`. Kiểm từng hàm export: đầu vào hợp lệ, rỗng/null, biên, thuộc tính thiếu, kế thừa, ký tự tiếng Việt có dấu, XML giả ngắn.

## Ràng buộc (AGENTS.md)
Chỉ dữ liệu giả (mã ca CA-001...), không tên bệnh nhân. KHÔNG sửa code sản phẩm: CHỈ tạo các tệp test mới nêu trong brief. Dùng `node:test` + `node:assert/strict`, comment tiếng Việt, mỗi tệp test dưới 200 dòng (kể cả dòng trống), không thêm thư viện, không `console.*`. Test phải CHẶT: mỗi test phải đỏ nếu ai đó đổi hành vi (đọc code kỹ, thử chạy thật trước khi chốt kỳ vọng; chỉ khẳng định hành vi code THỰC SỰ có, đừng đoán). Nếu thấy một hành vi trông như lỗi của code gốc thì KHÔNG khóa nó bằng test, hãy ghi vào báo cáo. Không sửa docs/ ngoài brief này, không sửa test cũ. Trước khi viết, tìm test cũ bằng `git grep -l <tên hàm> -- test` để biết đã có gì và tránh trùng.

## Tiêu chí nghiệm thu
Chạy và báo kết quả: `npx eslint <các tệp test>`, `node --test <các tệp test>`. Báo danh sách tệp, số test, điều chưa chắc.
