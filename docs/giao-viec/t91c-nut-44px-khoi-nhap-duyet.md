# T91c: nút bấm cao tối thiểu 44px ở khối nháp và duyệt

Theo góp ý soát repo mục 3.1: nhiều nút ở màn hình bác sĩ thấp hơn 44px (`py-1.5` khoảng 32–36px, `min-h-9` = 36px, `min-h-10` = 40px), khó bấm trên điện thoại. Nút chuẩn trong dự án dùng `min-h-11` (44px), ví dụ `components/doctor/speech-source-helpers.js` và `components/doctor/inline-confirm.js`.

## Cần làm (CHỈ sửa đúng các tệp dưới đây)
- `components/doctor/speech-export-tools.js`
- `components/doctor/doctor-note-source.js`
- `components/doctor/draft-mode-tabs.js`
- `components/doctor/draft-offer.js`
- `components/doctor/review-panel.js`

- Với mọi phần tử `<button>` và mọi thẻ `<label>`/`<a>` đóng vai nút bấm trong các tệp trên: thêm `min-h-11` vào className (thay `min-h-9`/`min-h-10` nếu có). Giữ nguyên chữ hiển thị, màu, `px-*`, chức năng, `onClick`, `disabled`.
- Nút nhỏ nằm cạnh nhau trong 1 hàng: đảm bảo hàng đó có `flex-wrap` (hoặc đã có) để không tràn ở màn hình rộng 360px. Không đổi bố cục khác.
- Nếu className được tạo bằng hàm/hằng trong cùng tệp thì sửa ở hằng đó.
- Nếu có test cũ so sánh đúng chuỗi className của các nút này (tìm trong `test/` bằng tên tệp), sửa test cho khớp, không xoá test.
- Thêm test mới `test/t91c-nut-44px-khoi-nhap-duyet.test.js` (dưới 100 dòng, `node:test`): đọc mã nguồn từng tệp trên bằng `fs.readFileSync`, kiểm mọi đoạn `<button` … `className` đều chứa `min-h-11` và không còn `min-h-9`/`min-h-10` ở nút.

## Cấm
Không sửa tệp nào khác ngoài danh sách và tệp test. Không thêm thư viện. Mỗi tệp dưới 200 dòng. Không commit, push, tạo PR.
