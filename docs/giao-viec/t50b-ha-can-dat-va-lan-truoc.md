# T50b: số đích và số cũ còn bị ghi thành số đo

Nguyên tắc: không chắc thì để trống. Số đích, tham khảo, số cũ KHÔNG BAO GIỜ thành số đo. Câu thường đang đọc đúng thì không được mất số.

## Lỗi (thử bằng extractVietYClinicalData({ handwritingText }) trong lib/merge/viet-y-extractor.js, xem boTuChuan.bpLeft/bpRight/bpGeneral)
1. `HA cần đạt: 130/80` đang ghi 130/80 thành tay TRÁI (chữ "t:" cuối từ "đạt:" bị hiểu là tay T). Đúng: cả ba ô trống. Kiểm cả các từ khác kết thúc bằng t/p đứng trước dấu ":".
2. `Sau uống thuốc lần trước HA 170/100` đang ghi 170/100. Đúng: trống.
3. `HA T/P: 150/90 / 145/85 tham khảo người lớn` (nhãn không ngoặc, kèm nhóm tuổi) đang ghi số đo hai tay. Đúng: trống cả hai, hai số vào `references`.

## Vẫn phải đúng như hiện tại
`Đau đầu từ hôm qua HA: 150/90` -> 150/90; `HA chưa đạt đích: 150/90` -> 150/90; `HA đạt đích 125/75` -> 125/75; `Tiền sử tăng huyết áp, HA: 150/90` -> 150/90; `HA T/P: 150/90 / 145/85. Tham chiếu HA: 120/80` -> hai tay đủ.

## File
Chỉ sửa trong lib/merge/viet-y-vitals-*.js và viet-y-reference-word.js (mỗi file dưới 200 dòng). Thêm test/viet-y-so-dich-con-lai.test.js với mọi câu trên (dữ liệu giả). Thêm một dòng cho brief này vào docs/README.md, ngay dưới dòng `giao-viec/t42-...`. Không sửa test cũ; test cũ trượt nghĩa là cách sửa sai. Regex không được backtracking cấp số nhân. Không thêm thư viện, không định dạng lại code cũ, không đọc file .env.
