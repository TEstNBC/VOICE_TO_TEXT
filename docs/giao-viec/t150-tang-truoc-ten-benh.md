# T150: "tăng" đứng trước tên bệnh không phải là kê thêm thuốc

## Lỗi
`sanitizeClaudeDraft` bỏ cả hai dòng `Tăng huyết áp 5 năm` và `Đang dùng amlodipin` ở Mục 4(g), vì chữ `tang` nằm trong `NEW_ORDER_PATTERN`.

## Phạm vi (người dùng đã duyệt, phương án hẹp)
- Hàm chung `hasNewOrderIntent` trong `lib/merge/new-order-intent.js`: xóa `tang <tên bệnh>` rồi mới soát `NEW_ORDER_PATTERN`.
- Danh sách đóng: huyết áp, men gan, đường huyết, mỡ máu, lipid máu, cholesterol, triglycerid, acid/axit uric, nhãn áp, tiểu cầu, bạch cầu, men tim, áp lực động mạch phổi (có thể kèm `vô căn`).
- Chỉ nới khi cả dòng không còn dấu hiệu liều hay cách dùng; có nghi ngờ thì như `main`.
- Rủi ro đã chấp nhận: bộ gộp hồ sơ A5 giữ câu `Đang dùng metformin tăng men gan`.
- Không đổi lớp chặn thêm T88/T103/T107/T109. Không chặt hơn `main`.

## Tiêu chí đạt
- Giữ cả hai dòng của các cặp tiền sử + thuốc đang dùng (cả chữ hoa, NFD).
- Vẫn bỏ: chỉnh thuốc (`tăng amlodipin`, `tăng liều`), liều, tần suất, chẩn đoán, kê đơn, PII.
- Test `test/t150-tang-truoc-ten-benh.test.js`, lint đạt.
