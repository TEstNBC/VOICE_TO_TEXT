# T132d: gỡ hẳn form cũ, web chỉ còn form BADT

Người dùng đã xem form BADT và yêu cầu bỏ form cũ. Màn hình và file tải về đều đã chạy bằng form BADT, nên việc này chỉ **xoá code và tệp không còn ai dùng**. Kết quả của form BADT không được đổi một ký tự.

Đọc `AGENTS.md`. Test đã được chuyển sẵn và `test/t132d-go-form-cu.test.js` đã viết sẵn: KHÔNG sửa, KHÔNG xoá tệp nào trong `test/`. Không sửa `docs/**`, `assets/README.md`. Không thêm thư viện, không đọc `node_modules`, không đọc `.env`, không chạy `npm run build`, không commit.

## 1. Xoá tệp (Claude đã `git rm` xong, agy không có quyền xoá tệp)

`assets/templates/viet-y-benh-an-mau.docx`; trong `lib/word-export/`: `docx-builder.js`, `viet-y-template-fill.js`, `viet-y-tables-fill.js`; trong `lib/word-preview/`: `measure-cell-map.js`, `measure-cells.js`, `measure-line.js`, `measure-rows.js`, `cell-typing.js`; `components/doctor/word-paper-cell.js`.

KHÔNG xoá: `viet-y-draft-parser*.js`, `viet-y-temp-rows.js`, `viet-y-placeholder.js`, `viet-y-appendix.js`, `viet-y-pi-*.js`, `badt-*.js`, `write-draft-block.js`, `lib/measures/**` (khối "Số đo"). Form BADT đang dùng chúng.

## 2. Sửa tệp (phần của agy)

Sửa trực tiếp ngay từng tệp dưới đây, không giao tác vụ tìm kiếm chạy nền, không dừng trước khi sửa xong hết. Đường dẫn đã ghi đủ.

- `lib/word-preview/edit-regions.js`: chỉ giữ `PREVIEW_DISCLAIMER`, `textOf`, `isInserted`, `region`, `findAppendixA`, `toPreviewDisclaimer`, `usableRegion` và hằng chúng cần. Bỏ `attachEditRegions`, `REGIONS`, `findBox`, `splitVaccineBox`, các hằng tiêu đề 4d–4g, `MEASURE_CELLS`.
- `lib/word-preview/template-parts.js`: bỏ `getTemplateParts` và cache của nó.
- `lib/word-export/viet-y-inline-fill.js`: bỏ `fillVietYInlineSections` và hàm, hằng chỉ nó dùng. `viet-y-inline-vitals.js`: bỏ `fillVietYInlineVitals` và phần chỉ nó dùng, giữ những gì `badt-vitals-parse.js` đang import.
- `lib/word-export/ooxml-edit.js`, `ooxml-xml.js` và tệp khác trong hai thư mục đó: bỏ export không còn ai dùng (test liệt kê tên).
- `components/doctor/word-paper-model.js`: bỏ `measureKeysOfTable`. `collectPlaces` vẫn trả `places.tables` là `Set` rỗng, vì `test/t132-man-hinh-form-badt.test.js` kiểm `tables.size === 0`.
- `components/doctor/word-paper-blocks.js`: đoạn và bảng vẽ thẳng, không còn `PaperMeasureCell`, `TableOffer`.
- `components/doctor/word-paper-draft-box.js`: bỏ `TableOffer`. `PaperOffer` giữ nguyên.
- `components/doctor/word-paper-editing.js`: bỏ `writeCell`, `cellSessionRef`, `startCellTyping`, `typeCell`, `readMeasureCell`, và `mergedDraft` trong giá trị trả về nếu không còn ai đọc. `open` vẫn phải gọi `setSettledDraft(mergedDraft)`. `word-paper.js` bỏ `writeCell` khỏi context tương ứng.
- `next.config.mjs`: hai route chỉ còn `./assets/templates/viet-y-badt-chuan.docx`.
- Comment trong code còn chữ "form cũ", "mẫu cũ" hoặc tên hàm, tệp đã xoá: viết lại cho đúng hiện trạng. Biến CSS chỉ ô số đo dùng (`--cell-touch-x`) nếu không còn nơi nào đọc thì bỏ.

Giữ nguyên `?v=badt` trong `hooks/use-word-template.js`.

## 3. Xong khi

`npm run lint` 0 lỗi, `npm test` 0 hỏng, `git status` chỉ có các tệp nêu trên. Mỗi tệp dưới 200 dòng, comment tiếng Việt. Báo cáo: tệp đã xoá, hàm đã bỏ, chỗ nào không chắc.
