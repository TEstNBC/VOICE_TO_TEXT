# T150: "tăng" đứng trước tên bệnh không phải là kê thêm thuốc

## Lỗi
`sanitizeClaudeDraft` bỏ cả hai dòng `Tăng huyết áp 5 năm` và `Đang dùng amlodipin` ở Mục 4(g), vì chữ `tang` nằm trong `NEW_ORDER_PATTERN`.

## Phạm vi (người dùng đã duyệt, phương án hẹp)
- Hàm chung `hasNewOrderIntent` trong `lib/merge/new-order-intent.js`: xóa `tang <tên bệnh>` rồi mới soát `NEW_ORDER_PATTERN`.
- Danh sách đóng: huyết áp, men gan, đường huyết, mỡ máu, lipid máu, cholesterol, triglycerid, acid/axit uric, nhãn áp, tiểu cầu, bạch cầu, men tim, áp lực động mạch phổi (có thể kèm `vô căn`).
- Chỉ nới theo danh sách cho phép (không dùng danh sách cấm): cả dòng chỉ gồm cụm `tăng <tên bệnh>`; `tiền sử`, `đang dùng`, `đang uống`, `tự mua`, `có`, `và`, `kèm theo`; tên thuốc dự án nhận ra; mốc `<chữ số> năm/tháng/tuần/tuổi/ngày tuổi`; dấu câu, khoảng trắng.
- Chữ có dấu phải đúng dấu (`dừng`, `đáng` trùng dạng bỏ dấu với `dùng`, `đang`).
- Còn sót chữ hay số nào thì đúng như `main`.
- Rủi ro đã chấp nhận: bộ gộp hồ sơ A5 giữ câu `Đang dùng metformin tăng men gan`.
- Không đổi lớp chặn thêm T88/T103/T107/T109. Không chặt hơn `main`.

## Tiêu chí đạt
- Giữ cả hai dòng của các cặp tiền sử + thuốc đang dùng (cả chữ hoa, NFD).
- Vẫn bỏ: chỉnh thuốc (`tăng amlodipin`, `tăng liều`), liều, tần suất, chẩn đoán, kê đơn, PII.
- Vẫn bỏ: đuôi y lệnh hoặc liều không có chữ số (`dừng`, `thôi`, `cắt`, `phối hợp`, `twice daily`, `cách bữa`, `hs`...), cả câu đơn lẫn cặp dòng.
- Test `test/t150*.test.js`, lint đạt.
