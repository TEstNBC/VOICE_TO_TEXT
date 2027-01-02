# T132b: vòng sửa 1, cảnh báo dòng không in ra Word và mẫu cũ trong bộ nhớ đệm

Code T132 đã có trên nhánh (chưa commit). Test viết sẵn: `test/t132b-canh-bao-dong-an.test.js`, KHÔNG sửa nó. Không đổi mode `final` của `fillBadtTemplateXml`, không sửa bộ đọc nháp, `word-safe-draft.js`, form cũ, `docs/README.md`. Không đọc `node_modules`, không thêm thư viện.

1. **Nặng: mất cảnh báo ở 4d, 4e.** Dòng như `Nhiệt lưu thấp hơn hôm qua`, `Bảng PI đo lại chiều nay` bị bộ đọc nháp bỏ: không có trên tờ, không có trong file tải về, không có cảnh báo. Trong `lib/word-preview/badt-edit-regions.js`, với `sec4d` và `sec4e`, gắn `hiddenLines` và tiêu đề `... · có N dòng không in đủ ra Word` như `wholeCell` trong `edit-regions.js`.
   - Dòng bị ẩn là dòng có trong ô của nháp nhưng KHÔNG có trong `parsedDraft.sec4dLines` / `sec4eLines` của `buildPreviewData`. Bỏ qua dòng trống, dòng kẻ `────`.
   - So trên bản đã qua `toWordSafeDraft` và che PII, để dòng được thêm "–" không bị báo nhầm. Không dùng `listHiddenLines` (nó tính theo bảng của form cũ nên báo thừa).
   - Chữ trong `hiddenLines` cũng phải là bản đã che PII.
2. **Vừa: trình duyệt còn giữ mẫu cũ tới 10 phút.** `hooks/use-word-template.js`: đổi địa chỉ thành `/api/mau-word?v=badt`. `buildPaperModel` trả `null` khi mẫu thiếu neo của form BADT (kiểm mọi neo trong `BADT_BOX_GROUPS`), để hiện thông báo lỗi có sẵn thay vì tờ giấy thiếu chữ.
3. **Nhẹ: (g) đứng trước (f).** `splitSec4fg` cắt theo số dòng nên hai khung đổi chữ cho nhau. Khung 4f phải luôn hiện chữ của (f), khung 4g hiện chữ của (g).
4. **Nhẹ: chữ cũ.** `word-paper-toolbar.js`: `Bấm khung xanh để sửa`. Comment `fillVietYTemplateXml` trong `word-paper.js` đổi thành tên hàm mới. Bỏ `MOVING_KEY` trong `word-paper-editing.js` vì khung 4f không còn đổi chỗ.

Mỗi tệp dưới 200 dòng, comment tiếng Việt. Xong khi `npm run lint`, `npm test` đạt hết. Không chạy `npm run build`.
