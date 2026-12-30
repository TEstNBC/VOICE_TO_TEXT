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
