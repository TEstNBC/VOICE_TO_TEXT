# T61: ô số đo (nhiệt, PI) trên tờ Word rộng hơn khi chạm bằng ngón tay

## Vấn đề
Trên điện thoại 360px, tờ Word bị thu nhỏ (khoảng 34%). Từ T55, ô số đo cao tối thiểu 28px khi chạm, nhưng bề ngang vẫn chỉ 18–34px (đo bằng Chrome). Ngón tay dễ chạm nhầm sang ô bên cạnh. KHÔNG được nới `min-width` thật vì sẽ làm cột bảng giãn ra, lệch bố cục tờ.

## Cần làm (chỉ sửa `components/doctor/word-paper-cell.js`)
- Mở rộng vùng chạm theo chiều ngang mà không đổi bố cục: thêm một phần tử giả `before:` (hoặc một `<span aria-hidden>` tuyệt đối) phủ rộng ra hai bên khoảng 10px vật lý, chỉ khi màn cảm ứng (`[@media(pointer:coarse)]:`). Phần tử đó nằm trong div `role="button"` hiện có để bấm vào vẫn kích hoạt `onClick` của div này. Div ngoài cần `relative`.
- Độ rộng bù tính theo `zoom` của tờ: tờ bị thu nhỏ thì cần bù lớn hơn theo `1/zoom` (xem cách `--cell-touch` đang tính ở file này). Dùng biến CSS tương tự, ví dụ `--cell-touch-x`.
- Không tăng chiều cao thêm, không đổi chữ, không đổi `id`, `aria-label`, `aria-describedby`, `tabIndex`, `onKeyDown`.
- Màn hình có chuột (máy tính): giữ nguyên hoàn toàn như cũ.
- Comment tiếng Việt ngắn nêu lý do.

## Cấm
Không sửa file nào khác ngoài `components/doctor/word-paper-cell.js` và `test/word-paper-cell-touch.test.js` (mới). Không thêm thư viện, không định dạng lại code cũ, không đổi kiểu xuống dòng của file. Không commit, push, tạo PR. File dưới 200 dòng.

## Test (`test/word-paper-cell-touch.test.js`, dưới 200 dòng)
Kiểm tĩnh bằng `node:test` đọc nội dung file `components/doctor/word-paper-cell.js`: có điều kiện `pointer:coarse` cho vùng chạm ngang, có biến `--cell-touch-x`, vẫn còn các thuộc tính `id={openButtonId}`, `role="button"`, `tabIndex={0}`, `aria-label`, và KHÔNG có `min-w-` trong lớp của div này.

## Nghiệm thu
`npm run lint`, `npm test` (riêng test `project-layout-rules` lỗi `.git` trong worktree là bình thường), `npm run build` đạt. Claude sẽ tự đo lại bằng Chrome ở 360px.
