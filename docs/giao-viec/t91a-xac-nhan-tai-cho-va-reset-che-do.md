# T91a: hỏi xác nhận ngay trên trang, chế độ nháp về mặc định khi đổi ca, build sạch cảnh báo mẫu Word

Theo góp ý soát repo (mục 2.4, 3.2, 4.1). Chưa làm mục 3.1 (nút 44px) ở đây vì đụng tệp của PR #103/#104.

## Cần làm
1. **Đổi ca thì chế độ nháp về "auto" (2.4).** `components/doctor/merge-panel.js:26` giữ `preferredMode` bằng `useState("auto")`; `components/doctor/doctor-workspace.js:169` không truyền `key`. Chọn "Văn bản thuần" ở CA-001 rồi sang CA-002 vẫn ở "Văn bản thuần". Sửa: reset về "auto" khi mã ca đổi (ưu tiên lưu `{ caseId, mode }` hoặc `key={currentCase.id}` nếu chắc không mất state khác cần giữ — kiểm kỹ, ghi lý do chọn trong comment).
2. **Bỏ `window.confirm` ở màn hình bác sĩ (3.2).** 3 chỗ: `doctor-workspace.js:102` (gộp lại ghi đè), `doctor-workspace.js:131` (chốt khi còn mục chưa chọn), `hooks/use-auto-draft.js:92` (ghép lại từ đầu). Thay bằng hộp xác nhận nằm ngay trong trang, kiểu `components/doctor/draft-offer.js` / thanh kho tạm: câu hỏi giữ nguyên chữ như hiện tại + 2 nút "Tiếp tục" / "Giữ nguyên", nút cao tối thiểu 44px (`min-h-11`), dùng được ở 360px, có `role="alertdialog"` hoặc `role="status"` hợp lý. Không thêm thư viện. Logic "cần hỏi hay không" tách thành hàm thuần để test.
3. **Build sạch cảnh báo theo dõi tệp động (4.1).** `lib/word-preview/template-parts.js:81` và `lib/word-export/docx-builder.js:17` đọc `path.join(process.cwd(), TEMPLATE_RELATIVE_PATH)`; `next build` in cảnh báo Turbopack. Đọc `node_modules/next/dist/docs/` (Next 16) về file tracing / `outputFileTracingIncludes` / cách đọc tệp tĩnh trong route, chọn cách đơn giản nhất để hết cảnh báo mà mẫu Word vẫn được đóng gói. Không đổi vị trí tệp mẫu `assets/templates/viet-y-benh-an-mau.docx`, không xoá chữ nào trong mẫu.

## Test (`test/t91a-xac-nhan-tai-cho.test.js`, < 200 dòng)
- Hàm quyết định hỏi xác nhận: đúng/sai cho 3 tình huống.
- Kiểm tĩnh: không còn `window.confirm` trong `components/doctor/**` và `hooks/**`; nút Tiếp tục/Giữ nguyên có `min-h-11`.
- Hàm reset chế độ khi đổi mã ca (hoặc kiểm tĩnh có `key` đúng).
- Kiểm tĩnh next.config / tracing nếu có đổi.

## Cấm
Không thêm thư viện. Mỗi tệp < 200 dòng. Không `console.*`, không `process.env` trong components/hooks. Chỉ dữ liệu giả.
