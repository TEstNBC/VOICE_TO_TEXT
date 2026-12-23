# T35a: Glucose hai giá trị (M5) và đơn vị mg/dL (M6)

## Bối cảnh
`parsePhieuPhAndGlucose` trong `lib/merge/viet-y-phieu-parser.js` chỉ giữ giá trị glucose đầu tiên. Phiếu có thể ghi hai giá trị, ví dụ `Glucose đói: 6.4 mmol/L, sau ăn 2h: 8.9 mmol/L` hoặc `Đường huyết 110 mg/dL (đói) | 160 mg/dL (sau ăn)`.

## Quyết định đã chốt (không đổi)
- Giữ `glucose` như cũ (giá trị đầu) để không vỡ code cũ; thêm `glucoseExtra`: mảng `{ label, value, unit }` cho các giá trị sau (tối đa 3). `label` lấy từ chữ gần số: `đói`, `sau ăn` (kèm `2h` nếu có), không có thì chuỗi rỗng.
- KHÔNG quy đổi mg/dL sang mmol/L (không tự sinh số). Bản nháp phải hiện đúng đơn vị gốc; nếu đơn vị là mg/dL thì thêm ghi chú `(mg/dL, chưa quy đổi)`.
- Số tham chiếu (trong ngoặc, sau "tham chiếu", khoảng `a - b`) vẫn bị loại như cũ.

## Việc cần làm
1. Parser: trả thêm `glucoseExtra`. `viet-y-phieu-parser.js` đang 190 dòng: tách phần glucose sang file mới `lib/merge/viet-y-glucose-parser.js` để mọi file < 200 dòng.
2. `lib/merge/viet-y-draft-composer.js`: dòng glucose hiện cả giá trị phụ, ví dụ `Glucose: 6.4 mmol/L (đói); 8.9 mmol/L (sau ăn 2h)`.
3. Test mới `test/viet-y-glucose-hai-gia-tri.test.js`: một giá trị (như cũ), hai giá trị đói/sau ăn, mg/dL có ghi chú, số tham chiếu không lọt vào `glucoseExtra`.

## Ràng buộc
- CHỈ sửa: `viet-y-phieu-parser.js`, file mới `viet-y-glucose-parser.js`, `viet-y-draft-composer.js`, test mới. KHÔNG sửa `viet-y-extractor.js`, `pii-and-rx-guard.js` (agent khác đang sửa).
- Nếu `viet-y-extractor.js` không tự chuyển `glucoseExtra` (nó spread `...phieu.phGlucose`), kiểm tra lại; nếu cần sửa extractor thì DỪNG và ghi vào báo cáo.
- Không thêm thư viện, không `console.*`, comment tiếng Việt chỗ quan trọng.
