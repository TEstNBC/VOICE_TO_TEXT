# T132: tờ Word trên màn hình dùng form BADT mới (làm sau khi T131 vào main)

Hiện trang bác sĩ vẫn vẽ form cũ, còn file tải về đã là form mới. Việc này làm hai bên giống nhau.

- `/api/mau-word` trả `assets/templates/viet-y-badt-chuan.docx`.
- `fillBadtTemplateXml` thêm `mode: "draft"`: chèn khung "BẢN NHÁP" theo neo của form mới để bác sĩ bấm vào sửa.
- Cập nhật neo trong `lib/word-preview/edit-regions.js`, `measure-cell-map.js`, `measure-rows.js`. Nhiệt lưu, PI, mạch nay là dòng chữ, không còn ô bảng: sửa qua khung nháp hoặc khối "Số đo" (T127).
- Số đo hiện hai chỗ (4.1 và B.V.1): chỉ 4.1 sửa được, B.V.1 tự theo.
- Xong thì gỡ form cũ: `viet-y-benh-an-mau.docx`, `docx-builder.js`, `viet-y-template-fill.js`, `viet-y-tables-fill.js`, `viet-y-inline-*.js` nếu không còn nơi dùng, và test của chúng.

Xong khi: sửa một ô trên màn hình thì file tải về đổi đúng chỗ; dùng được ở 360px; lint, test, build đạt.
