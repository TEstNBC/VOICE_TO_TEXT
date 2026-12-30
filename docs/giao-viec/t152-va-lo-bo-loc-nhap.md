# T152: vá 3 lỗ có sẵn trong bộ lọc nháp Claude và bộ gộp A5

## Lỗi
1. Nhiều dòng bị bỏ dây chuyền (`Tự ngưng` rồi hàng trăm dòng `Tăng huyết áp đang dùng amlodipin`) làm lọc chạy bậc hai.
2. `Ngưng` / `Tăng huyết áp đang dùng` / `amlodipin` được giữ cả 3 dòng.
3. `kelosartan`, `neustatin`, `newamlodipin`... được coi là tên thuốc nên lọt phần nới.

## Cách sửa
- Sau khi bỏ một dòng chỉ soát lại cặp mới tạo ra; kết quả y hệt thuật toán cũ.
- Dòng được cứu cách một mảnh y lệnh tối đa 2 dòng thì bỏ. Không chặn mọi bộ ba, vì sẽ mất câu hợp lệ (`... amlodipin` + `Ho khan`).
- Phần nới chỉ nhận tên thuốc có nguyên trong danh sách (danh sách riêng `lib/merge/relaxed-drug-names.js`).

## Tiêu chí đạt
- Không chặt hơn bản trước T150; câu hợp lệ của T150/T151 vẫn giữ.
- Trường hợp dây chuyền 60 000 ký tự xong trong khoảng 300 ms.
- Một dòng 57 000 ký tự xong dưới 1500 ms (cả bộ lọc nháp và A5).
- `test/t152*`, `test/t151*`, `test/t150*`, lint đạt.

## Vòng 2 (theo kết quả soát)
- Câu kể ("Ho đã ngưng", "Không", "Đau nhẹ thế thôi") không còn bị coi là mảnh y lệnh.
- Thêm cách viết y lệnh (Hoãn, Hold, D/c, Ngưng trước mổ, Kê thêm...).
- Dòng dài hơn 1000 ký tự không nới và kết quả soát dòng được nhớ lại, hết treo máy chủ.
- Thêm tên thuốc bản trước vẫn giữ vào `relaxed-drug-names.js`; test ở `test/t152b-manh-y-lenh-va-dong-dai.test.js`.
- Rủi ro còn lại: danh sách mảnh y lệnh là danh sách cấm nên không bao giờ kín.
