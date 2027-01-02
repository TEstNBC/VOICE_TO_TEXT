# T126i: sửa ô nhiệt không được làm mất chữ khác trên cùng dòng

Người dùng đã đồng ý làm thêm vòng này. Code T126d đến T126h đã có trên nhánh (chưa commit), giữ phần đã đúng, sửa hẹp nhất có thể. Test viết sẵn: `test/t126i-sua-o-khong-mat-chu.test.js`, KHÔNG sửa; `t126d` đến `t126h` vẫn phải đạt.

1. **Nặng: gõ hoặc xoá một ô nhiệt thì các ý khác trên dòng biến khỏi nháp.** `Trán: 36,7; bàn tay trái: 36,0`, sửa ô Trán thì mất `bàn tay trái: 36,0`. Chỉ sửa `writeTempLine` (`lib/word-preview/measure-line.js`), KHÔNG đổi cách đọc ô (`readRowLine`, `readValue`), vì ô phải hiện đúng chữ Word in.
   - Ý đầu của `parts.value` (trước `;` hoặc trước dấu phẩy có khoảng trắng theo sau) là giá trị của ô, bị thay bằng chữ vừa gõ. Dấu phẩy thập phân `36,7` không phải dấu tách.
   - Các ý còn lại giữ nguyên văn, chuyển ra cột ghi chú sau `|`. Ví dụ gõ 38,5: `Trán: 38,5°C | ngoài chuẩn (> max) bàn tay trái: 36,0`. Xoá ô: `Trán: [chưa có trong nguồn] | bàn tay trái: 36,0`. Nhãn `[Nguồn: …]` vẫn xử lý như hiện nay, không in hai lần.
   - **Bẫy:** màn hình gọi hàm ghi sau MỖI phím. Chữ bác sĩ gõ trong ô cũng có thể có dấu tách (`nóng, ẩm`), phím sau không được đẩy chữ của phím trước thành ghi chú. Cách đánh dấu: khi chữ vừa gõ có dấu tách thì ghi một cột trống ngay sau nó (`Trán: nóng, ẩm | | ghi chú cũ`, không có ghi chú thì `Trán: nóng, ẩm |`). Khi `parts.rest[0]` là chuỗi trống thì cả `parts.value` là chữ của ô, thay hết, không giữ lại ý nào.
2. **Nhẹ: tay trái viết tắt.** `Lòng bàn tay T: 36,0`, `Lòng bàn tay (T): 36,0`, `Bàn tay (trái): 36,0`: màn hình coi là lòng bàn tay phải, Word thì không. Loại thêm `T`, `(T)`, `(trái)` ở `ZONE_CLAUSE_MATCHERS.palm` (`lib/word-export/viet-y-temp-rows.js`), như `tay trái` hiện nay.

3. **Bổ sung sau khi đọc diff lượt 1 (mục 1, 2 đã xong, giữ nguyên).** `Trán: 36,7 (nóng, ẩm)` đang còn sót mảnh `ẩm)`; `Trán: 36,7 đo 8h` vẫn mất `đo 8h`. Sửa `trailingClauses` trong `measure-line.js`:
   - Ô mở đầu bằng số (`36,7`, `36,7°C`, `36,7?`) hoặc ngoặc vuông (`[36,7?]`), rồi tới khoảng trắng, `(`, `;` hoặc dấu phẩy có khoảng trắng: giữ TẤT CẢ chữ phía sau, bỏ dấu tách đứng đầu. `36,7 (nóng, ẩm); đau đầu` giữ `(nóng, ẩm); đau đầu`. `36,7 đo 8h` giữ `đo 8h`.
   - Ô mở đầu bằng chữ: như hiện nay, nhưng dấu tách nằm trong ngoặc tròn không tính. `nóng (đỏ, ẩm)` là một ý, không giữ gì.
   - Cột trống đánh dấu phải ghi đúng khi `trailingClauses(chữ vừa gõ)` khác rỗng (thay cho `CLAUSE_SEP_RE.test(value)`), để hai chỗ dùng chung một luật và gõ từng phím `36,7 đo lại` không sinh ghi chú rác.

Không làm: một vùng ghi hai lần, xoá lần đầu thì Word in lần sau. Chặn việc này sẽ làm mất số bác sĩ gõ dưới dòng `[chưa có trong nguồn]` có sẵn.

Mỗi tệp dưới 200 dòng, comment tiếng Việt, chỉ dữ liệu giả CA-001. Không đọc `node_modules`, không thêm thư viện, không sửa `docs/README.md`, không chạy `npm run build`. Xong khi `npm run lint`, `npm test` đạt hết.
