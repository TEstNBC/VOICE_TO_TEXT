# T132c: vòng sửa 2, nháp quá dài và khung không bị dời khi gõ

Test viết sẵn: `test/t132c-ca-bien.test.js`, KHÔNG sửa. Không đổi mode `final` của `fillBadtTemplateXml`, không sửa bộ đọc nháp, `word-safe-draft.js`, `docs/README.md`. Không đọc `node_modules`, không thêm thư viện, không chạy `npm run build`.

1. **Nháp dài hơn 12.000 ký tự bị cắt im lặng**, phần cuối không lên tờ và không có trong file tải về. Giữ giới hạn, thêm cảnh báo:
   - `lib/word-preview/preview-data.js`: trả thêm `isDraftTooLong`, tính trên đúng chuỗi đã làm sạch và che PII, trước khi cắt ở `WORD_MAX_DRAFT_LEN`.
   - `buildPaperModel` trả thêm `isTooLong` (boolean).
   - `components/doctor/word-paper.js`: khi `model?.isTooLong`, hiện khung `role="alert"` ngay trên tờ giấy, cùng kiểu màu `alert` đang có: `Bản nháp dài hơn 12.000 ký tự. Phần cuối không hiện trên tờ này và không có trong file Word tải về. Hãy rút bớt chữ.`
2. **Gõ thêm dòng ở 4a, 4e làm khung đang gõ bị dời trong DOM**, có thể ngắt bộ gõ tiếng Việt. Đoạn chèn đang đánh số chung cả tờ (`p-0`, `p-1`…). Chuyển `anchorOf`, `keyedBlocks` từ `word-paper-blocks.js` sang `word-paper-model.js` (export `keyedBlocks`), và đặt khóa đoạn không có paraId theo khối có tên cố định đứng ngay trước nó, ví dụ `p-after-<khóa khối trước>-0`. Thêm dòng ở một chỗ không được đổi khóa khối ở chỗ khác.
3. **`splitSec4fg` sai thứ tự khi (g) đứng trước (f) và có dòng trùng.** Chia theo thứ tự ô trong nháp: ô nào đứng trước thì lấy dòng trước.

Mỗi tệp dưới 200 dòng, comment tiếng Việt. Xong khi `npm run lint`, `npm test` đạt hết.

## Bổ sung sau khi soát

Các mục 1–3 đã làm xong, giữ nguyên. Chỉ còn một chỗ ở `toDraftLines` (`lib/word-preview/preview-data.js`): chuỗi bị cắt lần đầu ở `WORD_MAX_DRAFT_LEN + 128`, sau đó che PII và bỏ dấu cách cuối dòng có thể co lại dưới 12.000, nên đã mất chữ mà `isTooLong` vẫn là `false`. Sửa: `isTooLong` cũng là `true` khi lần cắt đầu có bỏ chữ. Chỉ sửa tệp này.
