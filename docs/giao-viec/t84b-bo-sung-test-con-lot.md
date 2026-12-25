# T84b: bổ sung test cho các ca còn lọt (chỉ thêm test, không đổi code)

## Vấn đề
Reviewer gây lỗi cố ý trên bản sao nguồn và 13 lỗi vẫn lọt (test vẫn đạt). Cần thêm ca để mỗi lỗi dưới đây làm test ĐỎ. Đọc nguồn để chọn đầu vào đúng; chỉ dữ liệu giả.

## Việc cần làm
Sửa 3 tệp test sẵn có trong `test/` (thêm ca, không xóa ca cũ) và tạo thêm 1 tệp mới nếu tệp cũ sắp vượt 190 dòng:
- `test/viet-y-labeled-reference.test.js` đã 183 dòng, nên đặt ca MỚI của nhóm này vào tệp mới `test/viet-y-labeled-reference-more.test.js`. Chỉ sửa tiêu đề dòng 152 ("từ chối chữ thường" sai: " cảm giác" bị từ chối vì không phải đơn vị, đổi tiêu đề cho đúng).
- `test/viet-y-measured-thermal.test.js` (174 dòng, thêm tối đa ~14 dòng; nếu không đủ chỗ thì đặt vào tệp mới `test/viet-y-measured-thermal-more.test.js`).
- `test/viet-y-arm-text.test.js` (112 dòng).

Ca cần thêm (mỗi ca bắt đúng một lỗi cố ý):
1. `lib/merge/viet-y-thermal-value.js` `toThermal`: biên nhiệt độ: giá trị "25" và "45" phải KHÔNG null (đo đúng biên), "24" và "46" thì null (xác nhận ngoài biên).
2. `lib/merge/viet-y-measured-merge.js` (`combineReadings`, quanh dòng 19): ca phiếu và số cũ CÙNG có palm và sole, kiểm số phiếu được giữ; ca chỉ số cũ có palm thì rơi về số cũ.
3. `lib/merge/viet-y-vitals-arm-text.js` `normalizeArmLine`: (a) dòng có chữ số cũ ngay trước nhãn "HA T/P" (số cũ không được lấy làm số đo); (b) đầu vào ở dạng NFD (ký tự tổ hợp, ví dụ tạo bằng `"Nhịp tim".normalize("NFD")`) phải ra cùng kết quả như NFC; (c) "nhịp tim T/P: 88/80" (cặp trong dải 70-299) phải tách thành hai số theo tay (ca hiện có dùng 78/80 nên không bắt được).
4. `lib/merge/viet-y-labeled-reference-label.js` (`findReferenceHits`, `stripLabels`): từ khóa "Natri: 140", "Kali", "Canxi" nhận đúng loại (kiểm cả `keywordKind`/KEYWORD_RE); dòng "126/78, (tham chiếu); Mạch 70" (kiểm dấu ngăn `|;(` kết thúc mục); dòng "HA: T 126/78, P 80 (tham chiếu)" không ghép cặp (khác dạng); hai bên khác đơn vị không ghép cặp; "T 126/78, T 120/80 (tham chiếu)" cùng bên: kiểm đúng hành vi của `sharedHit`. Ghép nhiều từ khóa trong một dòng: kiểm cả các phần tử kết quả, không chỉ phần tử đầu.
5. `lib/merge/viet-y-labeled-reference-value.js`: `VALUE_RE` với số dính số ("1.126/78 (tham chiếu)" phải xử lý đúng theo nguồn) và đơn vị "℃" ("36,5℃" nhận được).

## Ràng buộc (AGENTS.md)
Chỉ dữ liệu giả. Không sửa code sản phẩm, không thêm thư viện, không `console.*`. Mỗi tệp dưới 190 dòng. `node:test`, `node:assert/strict`, comment tiếng Việt. Nếu hàm hành xử khác điều bạn đoán, ghi test theo HÀNH VI THẬT và thêm 1 dòng comment "lưu ý" (đừng sửa hàm).

## Tiêu chí nghiệm thu
`node --test` trên các tệp test T84 đạt; `npm run lint` đạt. Báo danh sách tệp, số ca thêm, và hàm nào hành xử lạ.
