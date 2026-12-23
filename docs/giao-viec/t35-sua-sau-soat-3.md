# T35: sửa sau soát lần 3

## Nguyên tắc mới (người duyệt đã sửa code guard)
Không câu nào `main` chặn mà nay lọt. Cụ thể:
- `INLINE_DIAGNOSIS_RX_PATTERN` và `DOSAGE_RX_PATTERN` trả về ĐÚNG như main; bỏ miễn đồ uống. `nên uống 300 ml nước ép`, `nên uống 200 ml sữa` giờ BỊ chặn (chấp nhận).
- Mẫu cũ chỉ được miễn (phủ định/tiền sử) khi cả `legacyDosagePresentInInput` (bản sao main) và hàm mới đều thấy số trong nguồn.
- Miễn tự khai không nguồn CHỈ áp cho `BARE_VERB_DOSE_PATTERN`. Câu nào khớp mẫu cũ (vd `tiền sử uống 2 viên/ngày`, có "/ngày") vẫn bị chặn khi không nguồn — giống main.
- Tự khai bị bỏ miễn nếu sau cụm tự khai còn động từ dùng thuốc thứ hai, hoặc có `sẽ|đề nghị|lên|nâng|yêu cầu`.
- Liều dính sau gạch (`amlodipin-10mg`) được tách ra để đếm.

## Nhóm B — test (file: `test/viet-y-che-ten-va-lieu.test.js`; tách thêm `test/viet-y-lieu-sau-soat-3.test.js` vì file cũ sát 200 dòng)
Sửa 5 test đang fail cho đúng nguyên tắc trên (đừng sửa code lib). Thêm test, phải CHẶN: `đang uống 1 viên amlodipin-10mg mỗi ngày`, `đang uống 1 viên coversyl-5mg`, `đang uống amlodipin sẽ uống 10 mg`, `đang uống amlodipin nâng lên uống 10 mg`, `đang dùng amlodipin đề nghị uống 10 mg`, `đang uống metformin lên liều uống 1000 mg`, `tự mua không hiệu quả yêu cầu uống 500 mg`, `nên uống 200 ml nước lactulose`, `nên uống 100 ml sữa phosphalugel`, `nên uống 300 ml nước, thuốc ho ngày 2 thìa`, `nên uống 300 ml nước ép`. KHÔNG chặn: `bệnh nhân khai đang uống 2 viên`, `uống 500ml trà gừng`, `tập thở 10 phút`. Thêm một test "đối chiếu main": với danh sách ≥20 câu liều/chẩn đoán, nếu bản main chặn thì bản mới cũng phải chặn (nhúng sẵn kết quả main dưới dạng mảng kỳ vọng `true`).

## Nhóm A — glucose (file: `lib/merge/viet-y-glucose-parser.js`, `test/viet-y-glucose-hai-gia-tri.test.js`)
`Glucose: 6.4 mmol/L, 5.2 mmol/L Triglycerides` (và `Urea`, `TG`, `mỡ máu`) → không có giá trị phụ. Dùng `Triglycerid(?:es?)?`, thêm `Urea|TG|mỡ\s*máu`. Chắc hơn: giá trị phụ KHÔNG có nhãn (đói/sau ăn) mà theo sau còn chữ cái (khác đơn vị) thì bỏ. `Glucose: 6.4 mmol/L / 5.2 mmol/L (HbA1c)` → không gắn nhãn HbA1c (bỏ giá trị phụ).

## Chung
Mỗi file < 200 dòng, không console.*, comment tiếng Việt.
