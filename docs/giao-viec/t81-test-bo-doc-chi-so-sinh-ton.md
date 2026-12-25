# T81: test trực tiếp cho bộ đọc chỉ số sinh tồn, đường huyết và số PI (chỉ thêm test, không đổi code)

## Vấn đề
Các hàm thuần trong `lib/merge/` sau chưa có test gọi thẳng. Chúng quyết định số đo nào (huyết áp, mạch, đường huyết, PI) được đưa vào bản nháp, nên sai một ca là lệch số cho bác sĩ.

## Việc cần làm: tạo 3 tệp test mới (mỗi tệp dưới 190 dòng)
Đọc kỹ từng tệp nguồn (cả chú thích đầu hàm) để chọn đầu vào ĐÚNG; dữ liệu hoàn toàn giả.

1. `test/viet-y-vitals-reader.test.js` cho `lib/merge/viet-y-vitals-reader.js`: `parseDecimal` ("37,5" và "37.5" cùng ra 37.5; chuỗi lạ theo đúng mã), `cleanCellText`, `extractVitals4a`, `parsePhieuVitals` (đủ HA hai tay, mạch, nhịp thở, SpO2, nhiệt độ; thiếu một chỉ số; số bất thường).
2. `test/viet-y-vitals-scope-side.test.js` cho `lib/merge/viet-y-vitals-scope.js` và `lib/merge/viet-y-vitals-side.js`: `clauseBefore`, `dropSincePhrase`, `isOldBefore`/`isOldAfter` (số "cũ", "trước đây" bị loại, số hôm nay giữ), `makeOldValueFilter`, `isOtherArmDoubtful`, `unclearArmAt`, `splitBySide` (tay trái/phải, T/P, dòng không rõ tay).
3. `test/viet-y-glucose-pi.test.js` cho `lib/merge/viet-y-glucose-gap.js`, `parsePhieuGlucose` của `lib/merge/viet-y-glucose-parser.js` và `lib/merge/viet-y-pi-pair.js`: `hasTrailingAnalyte`, `isValidGlucoseGap` (khoảng giữa nhãn glucose và số hợp lệ / bị chen chất khác), `parsePhieuGlucose` (mmol/l và mg/dL, đói/sau ăn), `PI_PAIR_RE`/`PR_PAIR_RE`, `piValue` (số thập phân giữ đủ chữ số, ghi chú kèm theo).

## Ràng buộc (AGENTS.md)
Chỉ dữ liệu giả. Không sửa code sản phẩm, không thêm thư viện, không `console.*`, không ghi đĩa. Chỉ tạo đúng 3 tệp test trên; không sửa tệp nào khác. `node:test` và `node:assert/strict`, comment tiếng Việt. Nếu hàm hành xử khác điều bạn đoán, ghi test theo HÀNH VI THẬT và thêm 1 dòng comment "lưu ý" (đừng sửa hàm). Hàm cần tham số phụ (ví dụ `guard`) thì đọc nơi gọi (`lib/merge/viet-y-phieu-parser.js`) để dựng đúng.

## Tiêu chí nghiệm thu
`node --test` trên 3 tệp mới đạt; `npm run lint` đạt. Báo danh sách tệp, số ca, và hàm nào hành xử lạ.
