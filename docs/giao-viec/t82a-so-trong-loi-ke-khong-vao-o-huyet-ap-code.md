# T82A: số đứng sau lời kể triệu chứng không được lọt vào ô huyết áp (phần SỬA CODE)

## Lỗi (đã tái hiện)
`extractVitals4a("HA T: 118/74, đau ngực P: 150/90")` (trong `lib/merge/viet-y-vitals-reader.js`) trả `bpRight: "150/90"`: số nằm sau lời kể "đau ngực" bị nhận làm huyết áp tay phải. Dòng mở đầu bằng "Tay ..." thì đã an toàn nhờ `unclearArmAt`; dòng KHÔNG mở đầu bằng "Tay" (mở đầu bằng "HA T:", "T:", "P:"...) thì `unclearArmAt` trả hết dòng nên không chặn gì (xem `lib/merge/viet-y-vitals-side.js`, hàm `unclearArmAt`, nhánh `if (!head || !/tay/iu.test(head[0])) return line.length;`). `parsePhieuVitals` với cùng dòng đã để trống, không cần sửa.

## Cách sửa (chỉ sửa MỘT tệp: `lib/merge/viet-y-vitals-side.js`)
Trong `unclearArmAt`, giữ NGUYÊN toàn bộ hành vi cho dòng mở đầu bằng "Tay ..." (nhánh hiện có). Với mọi dòng còn lại (không có `head` hoặc head không chứa "tay") thay `return line.length` bằng một lượt quét tối thiểu:
1. `let side = null`. Duyệt `line.matchAll(SIDE_MARK_RE)`.
2. Nhãn đứng đúng chỗ (`isAnchored(line, m.index)` là true): đặt `side = isLeftMark(m)`, tiếp tục.
3. Nhãn KHÔNG đứng đúng chỗ (đứng sau lời kể như "đau ngực P: 150/90"): nếu `side !== null` và `isLeftMark(m) !== side` thì `return m.index`; ngược lại bỏ qua.
4. Hết vòng lặp thì `return line.length`.
Cập nhật comment ngay trên nhánh cho đúng (không còn nói "T:/P: trơ giữ nguyên" vô điều kiện; nói rõ: dòng không mở đầu bằng "Tay" chỉ bị cắt khi có nhãn tay KHÁC đứng sau lời kể).
Kỳ vọng sau sửa: `unclearArmAt("HA T: 118/74, đau ngực P: 150/90")` trả đúng vị trí chữ "P"; `unclearArmAt("HA T: 118/74, P: 122/78")`, `unclearArmAt("HA T: 118/74 P: 122/78")`, `unclearArmAt("HA: P: 110/70, T: 112/72")` vẫn trả `line.length`.

## Ràng buộc
Chỉ dữ liệu giả. Không thêm thư viện, không `console.*`. KHÔNG sửa bất kỳ tệp nào khác (kể cả test: một agy khác đang viết test trong cùng thư mục làm việc, tệp test không phải việc của bạn). Tệp `lib/merge/viet-y-vitals-side.js` phải dưới 198 dòng (`awk 'END{print NR}'`). Comment tiếng Việt.

## Tiêu chí nghiệm thu
Chạy `node --test` cho toàn bộ các test có chữ `viet-y` trong tên (`node --test test/viet-y-*.test.js`) và `npm run lint`: không test cũ nào bị hỏng NGOẠI TRỪ ca ở `test/viet-y-vitals-scope-side.test.js` dòng ~117-120 (ca "shortHead" khẳng định hành vi cũ; agy khác sẽ sửa ca đó, bạn đừng sửa). Báo: dòng đã đổi, test nào đỏ (nếu đỏ ngoài ca trên thì dừng và báo, đừng ép sửa thêm).
