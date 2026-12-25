# T87b: bổ sung test cho các ca còn lọt của xem trước Word (chỉ thêm test, không đổi code)

## Vấn đề
Reviewer gây lỗi cố ý trên bản sao nguồn và 12 lỗi vẫn lọt (test vẫn đạt), kèm 4 điểm nhẹ về nội dung test. Cần thêm/sửa ca để mỗi lỗi dưới đây làm test ĐỎ. Đọc nguồn (`lib/word-preview/docx-paragraph.js`, `docx-drawing.js`) để chọn đầu vào đúng; chỉ dữ liệu giả; tự dựng nút XML bằng object như các ca sẵn có.

## Việc cần làm (chỉ sửa/thêm trong 2 tệp test hiện có, và tạo tệp mới nếu tệp cũ sắp vượt 190 dòng)
`test/word-preview-drawing.test.js` đang 177 dòng và `test/word-preview-paragraph.test.js` 187 dòng. Ca MỚI hãy đặt vào hai tệp mới `test/word-preview-drawing-more.test.js` và `test/word-preview-paragraph-more.test.js` (mỗi tệp dưới 190 dòng, import và hàm dựng nút lấy giống tệp cũ). Trong tệp cũ chỉ sửa các tên/ca nêu ở mục B.

### A. Ca cần thêm (mỗi ca bắt đúng một lỗi cố ý)
Hình (`buildDrawing`, `drawing-more`):
1. Hình neo có `positionH` nhưng KHÔNG có `posOffset`: kiểm `left` ra 0 (hoặc đúng theo nguồn), không phải số khác.
2. Viền `a:ln` không có thuộc tính `w`: kiểm ra đúng độ dày mặc định (ví dụ chuỗi `1px solid ...`).
3. Viền `a:ln` không có `solidFill`: kiểm màu mặc định đúng theo nguồn.
4. Bóng (`effectLst/outerShdw`) không có `a:alpha`: kiểm hậu tố màu mặc định đúng theo nguồn (ví dụ kết thúc bằng `ff`).
5. Viền `a:ln` chứa `a:noFill`: kiểm KHÔNG có `border`.

Đoạn văn (`buildParagraph`, `paragraph-more`):
6. Tab ở ĐẦU dòng khi đoạn có `w:ind` firstLine/hanging: kiểm vị trí tab (textIndent được tính vào điểm bắt đầu).
7. Mốc tab trùng đúng điểm bắt đầu dòng (`pos === start`): kiểm tab đó có bị bỏ qua hay không đúng theo nguồn (đọc điều kiện `pos > start`).
8. Tab đầu dòng KHÔNG có `w:tabs`: kiểm bước tab mặc định (`+1`).
9. Đoạn có `w:ind right` âm quá khổ: kiểm kẹp mép phải (ví dụ ra `-75px` theo nguồn).
10. `numPr` có `numId="0"`: kiểm `nextLabel` KHÔNG được gọi (đoạn không có nhãn).
11. Nhãn danh sách KHÔNG có `hanging` (`hanging=0`): kiểm chữ nhãn có khoảng trắng đi kèm đúng theo nguồn (ví dụ `"1. "`).
12. Kiểm `block.style.fontFamily` của thẻ đoạn có được đặt.
13. Hình neo qua `buildParagraph`: đoạn có `w:ind left=300` + hình neo `relativeFrom="column"` với `posOffset` cố định: kiểm `anchor.left = offset - 20` (hoặc đúng theo nguồn) để chứng minh `paraLeft` được truyền từ đoạn sang hình.
14. Liên kết lồng: `w:hyperlink` nằm trong `w:hyperlink`, và hyperlink thiếu `r:id` nằm trong liên kết tốt: kiểm href của phần lồng kế thừa đúng.

### B. Sửa tên/ca sẵn có
- `test/word-preview-drawing.test.js` ca "alt không chèn được thẻ" (khoảng dòng 112-130): nó chỉ khóa việc hàm chưa đọc `wp:docPr`, không chứng minh chống chèn thẻ. Đổi tên thành "hiện chưa đọc docPr (khóa hành vi, lớp render mới chịu trách nhiệm chống chèn thẻ)".
- `test/word-preview-paragraph.test.js` khoảng dòng 61: tên ca có chữ "gạch ngang" nhưng không có `w:strike`. Thêm `w:strike` và kiểm `textDecoration`, hoặc bỏ cụm "gạch ngang" khỏi tên.

## Ràng buộc (AGENTS.md)
Chỉ dữ liệu giả. Không sửa code sản phẩm, không thêm thư viện, không `console.*`, không ghi đĩa. Mỗi tệp dưới 190 dòng. `node:test`, `node:assert/strict`, comment tiếng Việt. Nếu hàm hành xử khác điều bạn đoán, ghi test theo HÀNH VI THẬT và thêm 1 dòng comment "lưu ý" (đừng sửa hàm).

## Tiêu chí nghiệm thu
`node --test` trên các tệp test word-preview mới đạt; `npm run lint` đạt. Báo danh sách tệp, số ca thêm, và hàm nào hành xử lạ.
