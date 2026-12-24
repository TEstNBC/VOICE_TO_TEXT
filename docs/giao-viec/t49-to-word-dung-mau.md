# T49 – Tờ Word trên màn hình dựng từ đúng file mẫu của phòng khám

## Mục tiêu
Bác sĩ thấy và sửa nháp ngay trên tờ A4 dựng từ `assets/templates/viet-y-benh-an-mau.docx`, thay cho khung tự vẽ. Màn hình và file tải về dùng chung `fillVietYTemplateXml`.

## Luật chung
- JavaScript, Tailwind v4, không thêm thư viện, mỗi file code dưới 200 dòng, comment tiếng Việt ở chỗ quan trọng.
- KHÔNG sửa `lib/word-export/**`, `lib/merge/**`, `lib/auto-draft/**` (chỉ import). Không đọc `.env*`. Chỉ dữ liệu giả, không log nội dung khám.
- Không dùng `dangerouslySetInnerHTML`. Code chạy ở trình duyệt không được kéo theo `node:*` hay `process.env`.
- Giữ luật T46: tự ghép, không đè ô đã sửa, hiện "Nguồn đã đổi", khóa khi chờ duyệt hoặc đã ký.
- Mỗi người chỉ sửa file thuộc phần mình.

## Hợp đồng dữ liệu
```js
// GET /api/mau-word (bác sĩ đăng nhập) -> TemplateParts
{ documentXml, stylesXml, numberingXml, images: { [relId]: dataUrl }, watermark: { src, width, height } | null }

// lib/word-preview/sheet-model.js (phần A)
buildSheetModel({ documentXml, stylesXml, numberingXml }) ->
  { page: { width, paddingTop, paddingRight, paddingBottom, paddingLeft }, blocks: Block[] } // px, 96dpi
// style luôn là object CSS camelCase dùng thẳng cho React
Block = { type: "p", paraId, style, inlines: Inline[] }
      | { type: "table", style, columns: number[], rows: [{ height, cells: [{ colSpan, rowSpan, style, blocks }] }] }
Inline = { type: "text", text, style, href? } | { type: "br" } | { type: "tab" }
       | { type: "image", relId, width, height, anchor: null | { left, top } }
       | { type: "textbox", width, height, anchor, style, blocks }

// lib/word-preview/preview-data.js (phần B)
buildPreviewData({ mergedDraft, currentCase, labItems }) -> data cho fillVietYTemplateXml
// lib/word-preview/edit-regions.js (phần B)
attachEditRegions(blocks) -> blocks mới, gom khung BẢN NHÁP thành
  { type: "draft", key, title, isEmpty, blocks }   // key = khóa ô của extractEditableBlocksFromDraft, null nếu chỉ xem
  // ô chưa có chữ vẫn có một khối draft isEmpty tại đúng neo của mẫu
MEASURE_CELLS: { [paraId]: { blockKey: "sec4d"|"sec4e", rowKey, field, label } }
// lib/word-preview/measure-cells.js (phần B)
readMeasureCell(draft, cell) -> string            // "" nếu trống
writeMeasureCell(draft, cell, value) -> draft mới // chỉ đổi đúng số đó

// components/doctor/word-paper.js (phần C), props giữ nguyên như VietYWordSheet
<WordPaper mergedDraft currentCase labItems readOnly onChangeMergedDraft offers onResolveOffer />
```

## Chia phần
| Phần | File |
| --- | --- |
| A. Đọc mẫu | `app/api/mau-word/route.js`, `lib/word-preview/template-parts.js`, `sheet-model.js` và file phụ `docx-*.js`, `test/word-preview-model.test.js` |
| B. Dữ liệu và ghi ngược | `lib/word-preview/preview-data.js`, `edit-regions.js`, `measure-cells.js`, `test/word-preview-edit.test.js` |
| C. Giao diện | `components/doctor/word-paper*.js`, `hooks/use-word-template.js`, `hooks/use-paper-zoom.js` |
| Điều phối | `merge-panel.js`, `doctor-workspace.js`, bỏ hai file tờ Word cũ, cập nhật test cũ, tài liệu, thử Chrome |

## Nghiệm thu
- Tờ giấy có logo, bảng, màu chữ, hình mờ và đủ mục 1/ → 12/ như file mẫu; mục 7/ → 12/ chỉ xem.
- Chữ trên màn hình khớp chữ trong `document.xml` của file tải về với cùng một nháp.
- Bấm khung xanh, ô nhiệt, ô PI sửa được, không nhảy con trỏ; ô trống cũng sửa được.
- Phóng to, thu nhỏ, Vừa khung; từ 1024px chia 40/60; 360px một cột, không tràn ngang trang.
- Lint, test, build đạt; reviewer độc lập đạt.
