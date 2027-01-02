# T126e: dòng ngày tháng không được làm mất số đo khi mục 5 trống

Lỗi có sẵn trên `main`. Mục 5 (Mạch lý) trống, bác sĩ gõ `5/12 tái khám` ở mục khác: bộ đọc nháp hiểu `5/` là tiêu đề mục 5, mọi chữ phía sau nhảy sang Mục 5, file Word mất nhiệt lưu, glucose và dòng ngày tháng.

Nguyên nhân: `lib/auto-draft/word-safe-draft.js`. Bản đã thêm "–" có mục 5 trống là ĐÚNG, nhưng `losesMeasurement` tưởng mất mạch lý (`before.sec5.length > 0 && after.sec5.length === 0`) nên trả lại nháp gốc.

Sửa: chỉ coi là mất mạch lý khi ô mục 5 thật của nháp (dòng có khoá `sec5` trong `listDraftLines`, không tính dòng tiêu đề) có chữ mà bản sau khi sửa lại trống. Không đổi quy tắc khác.

Test viết sẵn: `test/t126e-ngay-thang-khong-doi-muc.test.js`, KHÔNG sửa. Xong khi `npm run lint`, `npm test` đạt hết. Không đọc `node_modules`, không thêm thư viện, không chạy `npm run build`, không sửa `docs/README.md`.
