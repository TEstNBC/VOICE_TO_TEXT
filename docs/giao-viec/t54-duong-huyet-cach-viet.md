# T54: đọc thêm các cách viết đường huyết sau số cũ

## Lỗi
Sau T52a, câu `Đường huyết lần trước 9,0, tái khám 8,4 mmol/L` để trống vì "tái khám" chưa có trong `GAP_WORD` (`lib/merge/viet-y-glucose-parser.js`).

## Cần làm
- Thêm cụm: trước ăn, buổi sáng/trưa/chiều/tối, chỉ còn, đã giảm còn, tái khám, đợt này, nhịn đói, ngày hôm nay, 7h sáng, và cách viết thường gặp tương tự.
- Mỗi cụm chỉ khớp theo MỘT cách (hai cách khớp cùng một chữ làm regex chạy rất lâu). Mở rộng test "câu lặp dài".

## Phải giữ
- Để trống: `hôm qua 9,0, chiều 11,0 mmol/L`; chất khác (kali, natri, magie...) kể cả sau từ mới; mức chênh `giảm 1,2 mmol/L`; số cũ hoặc số đích thứ hai.
- Mơ hồ thì để trống.

## Nghiệm thu
Có test cho từng cụm và từng ca phải để trống. Lint, test đạt. Tệp dưới 200 dòng.
