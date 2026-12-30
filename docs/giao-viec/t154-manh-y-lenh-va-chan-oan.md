# T154: mảnh y lệnh còn lọt và chặn oan sau T152

## Lỗi
1. Còn cách viết y lệnh tách 3 dòng lọt (`Tạm thời ngưng`, `Tối nay dừng`, `BS: không dùng`, `D.C`...).
2. Do T152: câu triệu chứng (`Giảm bạch cầu`, `Ngưng kinh 3 năm`, `Nôn tự dừng`) làm mất câu tiền sử bên cạnh.
3. Ngoại lệ `thở`/`tim`/`đã` quá rộng (`Ngưng do tim chậm` không bị coi là y lệnh).

## Cách sửa (chỉ `lib/claude-draft/command-fragment.js`)
- Dòng chỉ gồm ngưng/dừng + từ đệm thời gian, hoàn cảnh, chữ số (không có `đã`) là y lệnh.
- `không dùng/uống` nhận thêm tiền tố dặn dò và `nữa`; `khi ... thì ngưng`; `d.c`.
- `giảm` mở đầu chỉ tính khi đi với liều, thuốc, nửa hoặc tên thuốc.
- `tự ngưng` chỉ tính ở đầu dòng, sau `bn`, sau thuốc, hoặc câu `khi/nếu`.
- Ngoại lệ chỉ tính khi đứng ngay sau động từ.

## Tiêu chí đạt
- `test/t154*`, `test/t152*`, `test/t151*`, `test/t150*`, lint đạt.
- Không chặt hơn bản trước T150.
- `isCommandFragment` với 60 000 ký tự dưới 50 ms.

## Còn lại
- Danh sách mảnh y lệnh là danh sách cấm nên không bao giờ kín.

## Vòng 2: đổi chiều `giảm` và `tự ngưng` (mặc định là y lệnh)
- Dòng tối đa 8 từ mở đầu `giảm` là y lệnh, trừ khi ngay sau là triệu chứng/xét nghiệm trong danh sách miễn.
- `tự ngưng/dừng/ngừng` là y lệnh, trừ khi ngay trước là triệu chứng đã biết và dòng không nhắc thuốc.
- `đã` chỉ biến dòng thành câu kể khi đứng ngay trước `ngưng`/`dừng`; thêm từ đệm và `không sử dụng`, `không dùng từ mai`.
- `Ngừng kinh, ngưng thuốc`, `Ngưng đau thì ngưng` không còn được ngoại lệ `kinh`/`đau` cho qua.
- Test: `test/t154b-giam-va-tu-ngung.test.js`.

## Rủi ro đã chấp nhận
- `Khi nghỉ thì ngưng`, `Sáng nay ngưng`, `Đến tối thì ngừng` bị chặn oan (không phân biệt được với `Khi chóng mặt thì ngưng`); bác sĩ vẫn thấy cảnh báo "đã bỏ".
- `Phù chân, tự ngưng` được miễn dù có thể là dặn dò.
- `Giảm` + từ ngoài danh sách miễn (`Giảm nhiều`, `Giảm thuốc lá`) bị coi là y lệnh.
- Còn lọt như main: `Sáng mai ngưng giúp`, `Tháng sau ngưng`, `Chóng mặt thì ngưng`, `Không được dùng`, `Amlo ngưng`...; y lệnh bị bộ lọc tự bỏ (`Giảm amlodipine`, `Giảm Coversyl`) không làm mốc bỏ dòng bên cạnh.

## Vòng 3 (vòng cuối)
- Sau `giảm <triệu chứng>` còn ngưng/đổi/bỏ/thay/thêm/thuốc/viên/liều/tên thuốc thì không được miễn (`Giảm đau, ngưng thuốc`, `Giảm ho siro`).
- `tự ngưng` chỉ miễn khi TOÀN BỘ phần trước (bỏ `rồi`, `đã`) là đúng một triệu chứng trong danh sách, hoặc thuốc lá/thuốc lào.
- `tu dung` (không dấu) được coi là y lệnh.
- Rủi ro còn lại: triệu chứng ngoài danh sách vẫn bị chặn về phía an toàn (`Giảm Hb`, `Đau đầu tự ngưng`, `BN nôn tự dừng`); gõ không dấu không được miễn (trừ vài từ vốn không dấu như `ho`, `run`); danh sách mảnh y lệnh là danh sách cấm nên không kín.
- Soát vòng 3 (ĐẠT) ghi thêm 2 nhóm còn lọt, chỉ làm giữ thêm dòng tiền sử bên cạnh (dòng y lệnh tự nó vẫn xử lý như bản trước T152): `Nôn tự ngưng thuốc`, `Phù chân tự ý ngưng thuốc` (miễn chỉ xét phần trước `tự`); `Giảm đau còn nửa`, `Giảm đau 1/2`, `Giảm đau, hold`, `Giảm đau Amlor` (cách viết ngoài danh sách). Đề xuất việc sau.
