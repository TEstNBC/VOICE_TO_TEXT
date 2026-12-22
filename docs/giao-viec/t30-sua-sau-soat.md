# T30 (sửa sau soát): chặn các đường để số tham chiếu hiện thành số đo

Đọc `AGENTS.md`, `lib/merge/viet-y-phieu-parser.js` (195 dòng), `lib/merge/viet-y-extractor.js` (164 dòng), `lib/merge/pii-and-rx-guard.js`, `docs/giao-viec/t30-doc-phieu-bo-tu-chuan.md`, và hai file test `test/viet-y-phieu-parser.test.js`, `test/viet-y-phieu-bo-tu-chuan.test.js`. **Mọi test hiện có phải còn đạt.**

Nguyên tắc cứng: số tham chiếu/khoảng chuẩn **không bao giờ** được hiện thành kết quả đo. Khi nghi ngờ thì để trống (`[chưa có trong nguồn]`), không đoán. Vì mỗi file phải dưới 200 dòng (parser đang 195, extractor 164), **tách logic mới sang file mới** `lib/merge/viet-y-reference-guard.js` (hàm dùng chung cho cả parser lẫn `extractVitals4a` trong extractor), dưới 200 dòng.

## Sửa theo thứ tự ưu tiên (mỗi ý có chuỗi đầu vào mẫu và kết quả đúng)
**Mức cao**
- **C1/C2/C3 — từ khóa tham chiếu mở rộng:** bộ nhận diện tham chiếu (hiện chỉ "Tham chiếu/WHO/Ref/BT") phải thêm `Normal`, `chuẩn`/`chuan`, `bình thường`, `mục tiêu`/`target`, `range`, `ngưỡng`, `n:` (không dấu, không phân biệt hoa thường). Dùng chung cho parser và cho nhánh `bpGeneral`/`hrGeneral` của `extractVitals4a`. Mẫu: `- Tay trái: (Normal 126/78) 115/74` → bpLeft `115/74`; `- Tay trái: (chuẩn 126/78)` → bpLeft `""`; dòng `Huyết áp chuẩn 126/78` và tiêu đề `1. Chuẩn I - Huyết áp & Nhịp tim - nữ 40-49 chuẩn 126/78, mạch 70-75` → `bpGeneral ""` (không nhận bpGeneral nếu cùng dòng có từ khóa tham chiếu).
- **C4 — glucose:** bỏ nhánh dự phòng "lấy số đứng trước đơn vị" khi số đó đi sau từ khóa tham chiếu hoặc nằm trong khoảng `a - b`. Mẫu: `- Glucose huyết: Tham chiếu: 6 - 8 mmol/L` → glucose `null`; `- Glucose huyết (mục tiêu 6 - 8 mmol/L): 6.4` → `6.4`; `- Glucose huyết: (trống) chuẩn 6 - 8 mmol/L` → `null`.
- **C5/C6 — khoảng giá trị:** từ chối mọi số mà ngay sau nó là `\s*[-–]\s*\d` (khoảng). Mẫu: `pH nước tiểu: 7.00 - 7.45` → `""`; `- Tay trái: 115/74 | Nhịp tim: 70-75` → hrLeft `""`. Áp dụng cho pH, glucose, nhịp tim/mạch, SpO2 (cả `extractVitals4a`).
- **C7 — kê đơn lọt qua guard:** `containsUnauthorisedDiagnosisOrRx` (và/hoặc đường `riskPriority` từ nguồn "viết tay") phải chặn mẫu "động từ kê/cho/dùng/uống/tiêm/truyền/toa + tên thuốc + liều". Mẫu: `Ưu tiên xử lý: Điều hòa tiêu hóa, kê Amoxicillin 500mg` → `riskPriority.text` rỗng (bị chặn). Cẩn thận: không được chặn nhầm câu như "ổn định huyết áp", "cải thiện giấc ngủ và tập thở", "uống đủ nước"; các test guard hiện có phải còn đạt.

**Mức trung**
- **M1:** huyết áp phải thỏa tâm thu 70–260, tâm trương 30–160, tâm thu > tâm trương, và bỏ số nằm ngay sau chữ "đo". Mẫu `- Tay trái: đo 10/12 115/74` → `115/74`.
- **M2 — không trộn nguồn:** nếu parser phiếu trả bất kỳ giá trị huyết áp (hoặc nhịp tim) nào thì **không** dùng `oldVitals` cho nhóm đó (chọn nguyên một nguồn), để không ghép tay trái của phiếu với tay phải của lời nói/ghi chú bác sĩ. Mẫu: handwriting có tay trái `115/74`, doctorNote có `Huyết áp Tay phải: 150/95` → bpRight `""`.
- **M3 — PR rỗng:** `- Phổi: PI Trái 6.2 / Phải 5.8 | PR Trái / Phải 82` → prLeft `""` (không phải `"rái"`), prRight `82`. Nhóm PR phải khớp số, `[...?]` hoặc `(trống)`, nếu không thì để trống.
- **M4 — chỉ xét từ khóa ở ô chứa số:** cắt dòng theo `|` thành từng ô, chỉ xét từ khóa tham chiếu trong ô của chính giá trị đó. Mẫu: `- Tay trái: BT 115/74 | Nhịp tim: 82` giữ bpLeft `115/74` hoặc để trống (an toàn), **không** làm mất hay xáo hrLeft; `Ref 126/78 | Nhịp tim: 84` vẫn đọc được HR `84`.

**Mức thấp (làm hai ý này)**
- Dòng bắt đầu bằng số thập phân kiểu `6.2 ...` không được reset nhóm Tay/Chân hay khối Tóm lược: đổi mẫu `^\d+\.\s*` thành `^\d+\.\s+\S`.
- `inChuan1` phải tắt khi gặp tiêu đề Chuẩn II/III/IV kể cả khi thiếu số đầu dòng.

**Không làm lần này (ghi chú để người duyệt biết):** M5 (hai giá trị glucose đói/sau ăn chỉ giữ giá trị đầu), M6 (mg/dL không quy đổi), M7, M8 (che tên riêng trong "ưu tiên xử lý": cần sửa `maskResidualPii`, để việc riêng).

## Ràng buộc
Không đổi hành vi định dạng cũ (hai test viet-y hiện có đạt). Không thêm thư viện, không `console.*`, không `process.env`. Comment tiếng Việt chỗ quan trọng. Mỗi file dưới 200 dòng.

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt. Tự kiểm bằng `extractVietYClinicalData({ handwritingText })` với các chuỗi mẫu ở trên. Báo cáo cuối tiếng Việt, ngắn: file đã sửa/tạo, kết quả lint/test/build, mục nào chưa làm được.
