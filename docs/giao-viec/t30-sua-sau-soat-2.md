# T30 (sửa sau soát lần 2): hai hồi quy do bản sửa lần 1 gây ra

Đọc `AGENTS.md`, `lib/merge/pii-and-rx-guard.js` (185 dòng) và `lib/merge/viet-y-reference-guard.js` (102 dòng). **Mọi test hiện có (402) phải còn đạt.** Mỗi file dưới 200 dòng. Chỉ sửa 2 mục dưới đây, không đụng việc khác.

## Mục A (trung): bộ chặn kê đơn chặn nhầm lời khuyên lối sống
`DOSAGE_RX_PATTERN` (pii-and-rx-guard.js:36) có động từ `cho` ở nhánh `mg/g` và nhánh `lần/ngày`, nên các câu lành tính này bị thay bằng "[đã lọc…]":
- `cho bệnh nhân tập thở 3 lần mỗi ngày`
- `cho ăn 2 lần/ngày`
- `Cho 5 g muối vào nước`
- `cho thở 4 giây, giữ 2 giây, 3 lần mỗi ngày`

Cách sửa: chỉ coi `cho` là động từ kê đơn khi **ngay sau nó (trong khoảng ngắn) là `uống/tiêm/dùng/truyền` hoặc một tên thuốc**; ở các nhánh `mg/g` và `lần/ngày` bỏ `cho` khỏi danh sách động từ chung. Các động từ `kê/toa/uống/tiêm/truyền/dùng` giữ nguyên.

Phải VẪN bị chặn (true): `kê Amoxicillin 500mg`, `KÊ AMOXICILLIN 500MG`, `ke amoxicillin 500mg`, `Toa: Paracetamol 500mg`, `cho uống 2 viên`, `truyền 500 ml`, `kê Pred 5mg`, `cho uống Paracetamol 500mg`.
Phải KHÔNG bị chặn (false): bốn câu ở trên, và `cải thiện giấc ngủ và tập thở`, `cho bệnh nhân nghỉ ngơi 2 giờ`, `tập thể dục 30 phút, 5 lần/tuần`.

## Mục B (thấp): regex ngoặc bị chậm bậc hai
`stripReferenceParens` (viet-y-reference-guard.js:20) dùng `/\([^)\n]*\)/g`. Với nhiều dấu `(` không đóng, thời gian bậc hai: 10000 ký tự `(` mất 350 ms, `Phổi (` lặp 20000 lần mất 8,3 giây. Sửa thành `/\([^()\n]{0,200}\)/g` (ngoặc lồng và quá dài thì bỏ qua). Phải còn chạy đúng: `150/90 (BT 120/80)` → `150/90`, `(Normal 126/78) 115/74` → `115/74`. Sau sửa, 20000 ký tự `(` phải chạy dưới 50 ms.

## Cách làm
Làm trên nhánh `t30-doc-phieu-bo-tu-chuan`. KHÔNG sửa file test có sẵn và KHÔNG viết test mới (Carbon làm). Không commit, không push. Chạy `npm run lint` và `npm test` trước khi báo xong.
