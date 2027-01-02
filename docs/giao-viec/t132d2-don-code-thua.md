# T132d vòng 2: dọn code thừa còn lại của form cũ

Chỉ xoá code không còn ai dùng, không đổi hành vi. File Word và tờ trên màn hình phải giống hệt trước. Sửa trực tiếp từng tệp dưới đây, không giao tác vụ chạy nền, không xoá tệp, không sửa `test/` và `docs/`.

1. `lib/word-export/ooxml-edit.js`: bỏ `setParaText`, `shadeCellOfPara`, `cellRun`, `TC_ORDER_AFTER_SHD` và import `esc` nếu không còn dùng. `setParaRuns`: bỏ tham số `{ append }` và biến `existing` (không nơi nào truyền `append`); kết quả giữ như khi `append = false`. Sửa comment của hàm cho đúng. Giữ nguyên các hàm khác.
2. `lib/word-export/ooxml-xml.js`: bỏ khoá `yellowFill` trong `DRAFT_COLORS`.
3. `lib/word-export/viet-y-temp-rows.js`: bỏ chữ `export` ở hàm nào không được import ở tệp khác (tìm trong cả `lib/`, `components/`, `test/`; có tệp import thì giữ `export`). Dòng 2: sửa comment, bỏ ý "dùng chung cho khung sửa tờ Word".
4. `components/doctor/word-paper-model.js` và `components/doctor/word-paper.js`: bỏ `places.tables` (luôn rỗng). `collectPlaces` chỉ trả `{ drafts }`; chỗ lọc `unplacedOffers` chỉ kiểm `places.drafts`. Bỏ dòng comment "Giữ tables là Set rỗng…".
5. `components/doctor/word-paper-blocks.js` gần dòng 86: comment "khung và bảng đang sửa" sửa thành "khung đang sửa".

Tiêu chí: `npm run lint` 0 lỗi, `npm test` 0 hỏng. `npm run build` lỗi trong thư mục này vì `node_modules` là liên kết, không phải sửa.
