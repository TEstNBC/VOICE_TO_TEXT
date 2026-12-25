# T84: test trực tiếp cho các hàm đọc số đo, nhãn tham chiếu và nhiệt độ (chỉ thêm test, không đổi code)

## Vấn đề
Các hàm thuần trong `lib/merge/` sau chưa có test gọi thẳng. Chúng quyết định số nào là số đo hôm nay và số nào chỉ là khoảng tham chiếu, nên sai một ca là lệch số cho bác sĩ.

## Việc cần làm: tạo 3 tệp test mới
Đọc kỹ từng tệp nguồn (cả chú thích đầu hàm) để chọn đầu vào ĐÚNG; dữ liệu hoàn toàn giả.

1. `test/viet-y-labeled-reference.test.js` cho `lib/merge/viet-y-labeled-reference-label.js` và `lib/merge/viet-y-labeled-reference-value.js`: `keywordKind`/`KEYWORD_RE` (từ khóa nào ra loại nào), `SIDE_RE`, `stripLabels`, `findReferenceHits` (dòng có nhãn tham chiếu kèm số, dòng chỉ có số đo, hai tay), `VALUE_RE`/`LEAD_VALUE_RE`/`TAIL_UNIT_RE`, `isCleanGap`, `resolveKind`.
2. `test/viet-y-measured-thermal.test.js` cho `lib/merge/viet-y-measured-merge.js` (`combineReadings`, `mergeMeasured`: số phiếu ưu tiên hay số cũ, thiếu bên nào, mâu thuẫn) và `lib/merge/viet-y-thermal-value.js` (`toThermal`: nhiệt độ hợp lệ, ngoài khoảng, dấu phẩy thập phân, zone khác nhau).
3. `test/viet-y-arm-text.test.js` cho `lib/merge/viet-y-vitals-arm-text.js`: `normalizeArmLine` và hằng `DROPPED` (chuẩn hóa nhãn tay, "(bỏ)", dòng không đổi).

## Ràng buộc (AGENTS.md)
Chỉ dữ liệu giả. Không sửa code sản phẩm, không thêm thư viện, không `console.*`, không ghi đĩa. Chỉ tạo đúng các tệp test nêu trên; không sửa tệp nào khác (kể cả docs). `node:test` và `node:assert/strict`, comment tiếng Việt, mỗi tệp dưới 190 dòng. Nếu hàm hành xử khác điều bạn đoán, ghi test theo HÀNH VI THẬT và thêm 1 dòng comment "lưu ý" (đừng sửa hàm). Hàm cần tham số phụ thì đọc nơi gọi để dựng đúng.

## Tiêu chí nghiệm thu
`node --test` trên các tệp mới đạt; `npm run lint` đạt. Báo danh sách tệp, số ca, và hàm nào hành xử lạ.
