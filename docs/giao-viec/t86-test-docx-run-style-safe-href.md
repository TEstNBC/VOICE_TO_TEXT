# T86: test trực tiếp cho kiểu chữ trong xem trước Word và bộ lọc đường dẫn (chỉ thêm test, không đổi code)

## Vấn đề
Các hàm thuần trong `lib/word-preview/` chưa có test gọi thẳng. `safeHref` là chốt chặn an toàn (không cho đường dẫn nguy hiểm như `javascript:` lọt vào liên kết), còn các hàm kiểu chữ quyết định bác sĩ thấy chữ trong bản xem trước giống tệp Word mẫu đến đâu.

## Việc cần làm: tạo 2 tệp test mới
Đọc kỹ từng tệp nguồn (cả chú thích đầu hàm); dữ liệu hoàn toàn giả.

1. `test/word-preview-run-style.test.js` cho `lib/word-preview/docx-run-style.js`: hằng `TWIP_TO_PX`, `PT_TO_PX`, `SINGLE_LINE`; `round`; `hexColor` (mã hợp lệ, "auto", rỗng, chữ hoa/thường); `shadeColor`; `mergeRunProps` (thuộc tính nền + rPr ghi đè, bật/tắt đậm nghiêng gạch chân, rPr rỗng/null); `fontSizePx` (nửa điểm ra px, thiếu cỡ chữ); `fontFamilyCss` (tên font có dấu cách/ký tự lạ, dự phòng); `runCss` (ghép chuỗi CSS đúng và không chèn ký tự nguy hiểm).
2. `test/word-preview-safe-href.test.js` cho `safeHref` trong `lib/word-preview/docx-paragraph.js`: đường dẫn https/http/mailto hợp lệ, `javascript:`, `data:`, `vbscript:` (viết hoa, có khoảng trắng/ký tự điều khiển đầu chuỗi), rỗng/null/không phải chuỗi, đường dẫn tương đối. Đây là chốt an toàn nên cần nhiều ca.

## Ràng buộc (AGENTS.md)
Chỉ dữ liệu giả. Không sửa code sản phẩm, không thêm thư viện, không `console.*`, không ghi đĩa. Chỉ tạo đúng các tệp test nêu trên; không sửa tệp nào khác (kể cả docs). `node:test` và `node:assert/strict`, comment tiếng Việt, mỗi tệp dưới 190 dòng. Nếu hàm hành xử khác điều bạn đoán, ghi test theo HÀNH VI THẬT và thêm 1 dòng comment "lưu ý" (đừng sửa hàm). Hàm cần tham số phụ thì đọc nơi gọi (ví dụ `lib/word-preview/docx-model.js` hoặc các tệp gần đó) để dựng đúng. Mỗi mẫu/nhánh quan trọng cần ít nhất một ca khớp và một ca không khớp; sau khi viết, tự thử sửa nguồn trong đầu: nếu đổi một ngưỡng/regex mà test vẫn đạt thì thêm ca.

## Tiêu chí nghiệm thu
`node --test` trên các tệp mới đạt; `npm run lint` đạt. Báo danh sách tệp, số ca, và hàm nào hành xử lạ.
