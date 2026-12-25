# T82B: số đứng sau lời kể triệu chứng không được lọt vào ô huyết áp (phần VIẾT TEST)

## Bối cảnh
Lỗi: `extractVitals4a("HA T: 118/74, đau ngực P: 150/90")` (`lib/merge/viet-y-vitals-reader.js`) trả `bpRight: "150/90"` dù số nằm sau lời kể. Một agy khác đang sửa `unclearArmAt` trong `lib/merge/viet-y-vitals-side.js` để dòng không mở đầu bằng "Tay" cũng bị cắt khi có nhãn tay KHÁC đứng sau lời kể (nhãn không đứng đúng chỗ). BẠN CHỈ VIẾT TEST, KHÔNG sửa code trong `lib/`.

## Việc cần làm
1. Tạo `test/viet-y-so-trong-loi-ke.test.js` (dưới 190 dòng, `node:test` + `node:assert/strict`, dữ liệu giả, comment tiếng Việt) với các ca:
   - `extractVitals4a("HA T: 118/74, đau ngực P: 150/90")` → `bpLeft: "118/74"`, `bpRight: ""`.
   - Nhịp tim cùng kiểu: `extractVitals4a("Nhịp tim T: 72, đau ngực P: 95")` → `hrRight: ""` (đọc `lib/merge/viet-y-vitals-reader.js` để chọn câu đúng; nếu hành vi thật khác, ghi theo kỳ vọng AN TOÀN là để trống và nêu trong báo cáo).
   - Hai tay viết đúng vẫn đọc đủ: `"HA T: 118/74, P: 122/78"`, `"HA T: 118/74 P: 122/78"`, `"HA: P: 110/70, T: 112/72"` → cả hai tay có số tương ứng (nếu một ca hiện không đọc được cả hai tay ở bản gốc thì chạy thử trên `main` để biết rồi ghi kỳ vọng theo đúng hành vi cũ, không kỳ vọng mới).
   - Lời kể bằng chữ khác: `"HA T: 118/74; đau đầu, P: 150/90"` → `bpRight: ""`.
   - `unclearArmAt("HA T: 118/74, đau ngực P: 150/90")` trả đúng `indexOf("P: 150")`; ba dòng hai tay viết đúng ở trên trả `line.length`; dòng "Tay trái: 118/74, đau ngực tay phải: 150/90" vẫn trả `indexOf("tay phải")` (không đổi).
2. Sửa ĐÚNG MỘT ca cũ trong `test/viet-y-vitals-scope-side.test.js` (khoảng dòng 117-120): ca "shortHead" `"T: 118/74, đau ngực P: 150/90"` đang khẳng định `unclearArmAt(shortHead) === shortHead.length` (hành vi lỗi). Đổi kỳ vọng thành `shortHead.indexOf("P: 150")` và sửa comment "Lưu ý (cần xem lại)" thành mô tả hành vi mới (nhãn tay khác đứng sau lời kể bị cắt). Không sửa ca nào khác.

## Ràng buộc
Không sửa bất kỳ tệp nào ngoài 2 tệp test trên (không sửa `lib/`). Không thêm thư viện, không `console.*`. Dữ liệu giả.

## Lưu ý quan trọng
Tệp code đang được agy khác sửa CÙNG LÚC trong thư mục này: các ca "đau ngực P" sẽ ĐỎ cho đến khi họ xong. Bạn vẫn viết test theo kỳ vọng mới; hãy chạy `node --test test/viet-y-so-trong-loi-ke.test.js` ở cuối, nếu còn đỏ chỉ ở các ca "lời kể" thì báo rõ ca nào (đó là dấu hiệu code chưa sửa xong), còn ca hai tay viết đúng PHẢI đạt.

## Tiêu chí nghiệm thu
`npm run lint` đạt. Báo danh sách tệp, số ca, ca nào đỏ và vì sao.
