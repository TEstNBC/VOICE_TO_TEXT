# T138: hướng dẫn khung xanh khi tờ Word chưa có nháp

Lỗi người dùng gặp: ca chưa có dữ liệu thì tờ Word không có khung xanh nào, nhưng thanh phía trên vẫn ghi "Bấm khung xanh để sửa". Người dùng tìm không thấy khung.

Sửa trực tiếp các tệp dưới đây, không giao tác vụ chạy nền, không sửa `test/`, `docs/`, không thêm thư viện.

1. Tệp mới `lib/word-preview/paper-hint.js`: một hàm thuần
   `export function getPaperHint({ readOnly = false, hasBlocks = false, hasDraft = false, canFillSample = false } = {})` trả về `{ toolbarText, showEmptyNote, showFillButton }`:
   - `toolbarText`: `readOnly` thì "Chỉ xem, đang khóa sửa"; không khóa và `hasBlocks` thì "Bấm khung xanh để sửa"; còn lại là chuỗi rỗng.
   - `showEmptyNote`: bằng `!hasBlocks`.
   - `showFillButton`: chỉ đúng khi không `readOnly`, không `hasBlocks`, không `hasDraft`, và `canFillSample`.
2. `components/doctor/word-paper-toolbar.js`: nhận prop `hint` (chuỗi) thay cho `readOnly`; chỉ dựng thẻ `<p>` khi `hint` có chữ. Nhóm nút thu phóng thêm `ml-auto` để vẫn nằm bên phải khi không có dòng chữ.
3. `components/doctor/word-paper.js`: dùng `getPaperHint` (`hasDraft` là `Boolean(mergedDraft.trim())`, `canFillSample` là `Boolean(onFillSample)`). Trong ô thông báo "Chưa có nháp theo mẫu…" giữ nguyên câu chữ; khi `showFillButton` thì thêm bên dưới nút `type="button"`, `id="word-paper-fill-sample"`, chữ "Điền mẫu lời trao đổi", cao tối thiểu `min-h-11`, kiểu nút viền như nút "Ghép lại từ đầu" trong `merge-panel.js`, bấm thì gọi `onFillSample()` không truyền sự kiện. Thông báo có nút thì thẻ ngoài phải là `<div>`, chữ nằm trong `<p>`. `WordPaper` nhận thêm prop `onFillSample` và truyền xuống `Paper`.
4. `components/doctor/merge-panel.js`: nhận prop `onFillSample`, truyền cho `WordPaper`; khi `isSourceBusy` thì truyền `undefined`.
5. `components/doctor/doctor-workspace.js`: truyền cho `MergePanel` prop `onFillSample`: khi `currentDraft.speechText` đã có chữ (sau `trim`) thì `undefined` để không đè lời đã ghi, còn lại là `() => handleFillSample("speech")`.

Giới hạn: mỗi tệp dưới 200 dòng (`merge-panel.js` đang 195, `doctor-workspace.js` đang 192). Dùng được ở màn hình 360px. Comment tiếng Việt ở chỗ quan trọng. Không đổi nút "Điền mẫu" có sẵn ở các mục 1 đến 4, không đổi cách ghép nháp.

Tiêu chí: `npm run lint` 0 lỗi, `npm test` 0 hỏng (có `test/t138-huong-dan-khung-xanh.test.js`). `npm run build` lỗi trong thư mục này vì `node_modules` là liên kết, không phải sửa.
