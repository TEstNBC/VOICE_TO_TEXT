# T131 phần tiếp: viết hàm điền form BADT mới

Lượt trước dừng giữa chừng vì hết hạn mức. Yêu cầu đầy đủ ở `docs/giao-viec/t131-word-form-badt-moi.md` (đọc trước, làm đúng từng mục) và `docs/02-ky-thuat/anh-xa-form-badt.md`.

## Đã có, không làm lại

- `lib/word-export/badt-docx-builder.js`, `export-service.js`, `next.config.mjs`.
- Đã thêm `export` cho `PII_LABEL_RE`, `dropSessionDashes` (`viet-y-inline-fill.js`) và `parseArmPair` (`viet-y-inline-vitals.js`).

## Còn phải làm

1. `lib/word-export/badt-vitals.js`: đọc `parsedDraft.sec4a`, `sec4b`, `sec4c`, `tempRows`, `tempReferenceLines`, `piRows` thành dữ liệu; điền 4.1 và B.V.1 (a) đến (d). Ý nào không tách được thì đưa vào danh sách "dòng còn lại" để in nguyên văn.
2. `lib/word-export/badt-history.js`: mục 1, 2a, 2b, 2c, 3, 4f–4g, 5, 6 vào đúng chỗ theo bảng ánh xạ.
3. `lib/word-export/badt-fill.js`: export `fillBadtTemplateXml(templateXml, data)`, gọi hai tệp trên, cuối cùng chèn `closingBlock(data)` bằng `appendBeforeFinalSectPr`.
4. Viết trọn `test/t131-form-badt-moi.test.js` theo đủ 7 nhóm trong brief gốc (tệp hiện chỉ có phần đầu).
5. Sửa các test đi qua `exportApprovedCaseDocx` đang chờ chữ form cũ. Không xoá test.

Chú ý: `tempRows[].tempRaw` và các cột của `piRows` có giá trị `"[trống]"` khi thiếu. `setParaRuns`, `insertAfterPara`, `getParaSize`, `getParaXml` nằm ở `ooxml-edit.js`; `run`, `para` ở `ooxml-xml.js` (`run` nhận `bold`, `highlight`). Chèn nhiều đoạn sau cùng một neo thì ghép thành một chuỗi rồi chèn một lần để không ngược thứ tự.

Xong khi lint, test, build đạt.
