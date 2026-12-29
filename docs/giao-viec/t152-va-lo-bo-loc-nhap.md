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
- `test/t152*`, `test/t151*`, `test/t150*`, lint đạt.
