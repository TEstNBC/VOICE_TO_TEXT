# T30 (test sau soát lần 2): hai hồi quy A và B

Đọc `AGENTS.md`, `lib/merge/pii-and-rx-guard.js` (hàm `containsUnauthorisedDiagnosisOrRx`), `lib/merge/viet-y-reference-guard.js` (hàm `stripReferenceParens`) và `test/viet-y-tham-chieu.test.js` để theo cùng phong cách. **Chỉ tạo file mới** `test/viet-y-hoi-quy-lan-2.test.js` (dưới 200 dòng, `node:test` + `node:assert/strict`, dữ liệu giả). KHÔNG sửa code trong `lib/`, KHÔNG sửa file test có sẵn. Không commit, không push. Chạy `npm run lint` và `npm test` trước khi báo xong.

## Ca A: bộ chặn kê đơn (dùng `assert.equal(..., true/false)`)
Phải chặn (true): `kê Amoxicillin 500mg`, `KÊ AMOXICILLIN 500MG`, `ke amoxicillin 500mg`, `Toa: Paracetamol 500mg`, `cho uống 2 viên`, `truyền 500 ml`, `kê Pred 5mg`, `cho uống Paracetamol 500mg`, `cho Amoxicillin 500mg`, `cho bệnh nhân Paracetamol 500mg`.
Không được chặn (false): `cho bệnh nhân tập thở 3 lần mỗi ngày`, `cho ăn 2 lần/ngày`, `Cho 5 g muối vào nước`, `cho thở 4 giây, giữ 2 giây, 3 lần mỗi ngày`, `cải thiện giấc ngủ và tập thở`, `cho bệnh nhân nghỉ ngơi 2 giờ`, `tập thể dục 30 phút, 5 lần/tuần`.

## Ca B: `stripReferenceParens`
- `150/90 (BT 120/80)` sau khi bỏ ngoặc cắt khoảng trắng thừa phải bằng `150/90`.
- `(Normal 126/78) 115/74` → chứa `115/74` và không chứa `126/78`.
- Ngoặc không chứa từ khóa tham chiếu phải giữ nguyên: `Ghi chú (đo sau ăn) 6.4` còn nguyên `(đo sau ăn)`.
- Hiệu năng: chạy `"(".repeat(20000)` và `"Phổi (".repeat(20000)` phải xong dưới 500 ms tổng cộng (đo bằng `Date.now()`; dùng ngưỡng rộng để không chập chờn).
