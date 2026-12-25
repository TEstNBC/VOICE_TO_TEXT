# T60: bộ lọc cho qua câu theo dõi chỉ số có kèm tần suất

## Lỗi
"Theo dõi huyết áp hàng ngày", "Theo dõi huyết áp mỗi sáng", "Đo lại đường huyết sau 1 tuần" đang bị bộ lọc chẩn đoán/kê đơn chặn. Đây chỉ là lời dặn đo, không phải chẩn đoán hay thuốc.

## Cần làm
Mở rộng `isMonitoringOnly` trong `lib/merge/monitoring-only.js`: sau danh sách chỉ số được có MỘT cụm thời gian cố định ở cuối câu, ví dụ: hàng ngày, hằng ngày, mỗi ngày, mỗi sáng/trưa/chiều/tối, hàng tuần, mỗi tuần, tại nhà, 2 lần/ngày, 2 lần mỗi ngày, sau 1 tuần, sau 2 tháng, trước ăn, sau ăn.

## Phải vẫn chặn (có test)
- Có tên bệnh, thuốc, liều: "theo dõi tăng huyết áp hàng ngày", "theo dõi huyết áp, uống amlodipin 5mg hàng ngày", "theo dõi huyết áp sau uống thuốc", "kiểm tra đường huyết 2 lần/ngày, tiêm insulin", "theo dõi huyết áp 2 viên/ngày".
- Hai câu ghép mà một câu có thuốc.
- Tuyệt đối không nới thành "chữ bất kỳ". Số chỉ được đi với lần/ngày/tuần/tháng/giờ, tối đa 2 chữ số.

## Phạm vi
`lib/merge/monitoring-only.js` và test mới `test/viet-y-theo-doi-dinh-ky.test.js`. Test phải gọi cả `isMonitoringOnly` và đường thật qua `pii-and-rx-guard.js`. Không sửa `pii-and-rx-guard.js`, `pii-guard-patterns.js`. Regex không được chậm với chuỗi dài.

## Luật chung cho agy
- Chỉ sửa các tệp nêu ở "Phạm vi". Không định dạng lại code cũ, không xoá tệp.
- KHÔNG gọi codex_delegate. KHÔNG đọc `.env*`. Chỉ dùng dữ liệu giả.
- Comment tiếng Việt ở chỗ quan trọng, tệp dưới 200 dòng, không thêm thư viện, không `console.*`. Giữ kiểu xuống dòng sẵn có.
- Đang chạy trong git worktree: `npm run build` không chạy được (bỏ qua), và test "Thư mục gốc chỉ chứa tệp cấu hình khung bắt buộc" luôn trượt. Mọi test khác phải đạt.
- Báo cáo thật: test nào trượt thì ghi rõ, không sửa test cũ cho đạt nếu brief không cho phép.
