# T126f: vòng sửa sau soát T126d, T126e

Code T126d, T126e đã có trên nhánh (chưa commit), giữ nguyên phần đã đúng. Test viết sẵn: `test/t126f-nhiet-va-nguoi-nha.test.js`, KHÔNG sửa; `t126d`, `t126e` vẫn phải đạt, 3 mã hash không đổi.

1. **Nặng: số nhiệt vào sai vùng** (`viet-y-draft-parser.js`). `Tay: 36,2; Trán: 36,7` đưa cả cụm vào ô Trán. Sửa: luôn tách vế TRƯỚC rồi mới đếm vùng ở từng vế; khi đếm vùng nhận thêm `tay` đứng một mình và `đầu` ở đầu vế. Mỗi vế chỉ nhận khi nhãn (trước `:`/`=`/`|`) thuộc đúng một vùng. Có vế chỉ có nhãn mà không có số (`Trán, bàn tay: 36,5`) thì cả dòng để trống. Nhãn `tay trái` không phải vùng của bảng (bảng chỉ có lòng bàn tay phải).
   Vùng khác chỉ nhắc trong ghi chú, không kèm số (`Trán: 36,7 (chân lạnh)`) thì vẫn nhận số.
2. **Nặng: sửa một ô trên dòng gộp làm cả dòng trống** (`lib/word-preview/measure-cells.js`, `measure-line.js`). Với dòng gộp nhiều vùng tách được, khi ghi phải tách thành mỗi vùng một dòng rồi mới ghi ô, giữ nguyên số và ghi chú của các vùng kia. Không dùng cách làm mất chữ của dòng gốc.
3. **Nặng: bỏ nhầm câu kể ở Mục 1** (`viet-y-inline-fill.js`, `badt-admin.js`). `Người nhà: kể bệnh nhân ngủ ít` bị bỏ. Thay regex bằng hàm dùng chung, ví dụ `isIdentityLine(line)`: nhãn `người nhà`/`thân nhân` (có hoặc không có `:`, có thể kèm ngoặc như `(con gái)`) chỉ bị bỏ khi phần sau giống tên người, tức từ 2 chữ liền nhau viết hoa chữ đầu. Phần kiểm chữ hoa không dùng cờ `i`. Các nhãn `họ tên`, điện thoại, địa chỉ, email, CCCD vẫn bỏ như hiện nay.
4. **Nhẹ:** chữ trong ngoặc ở 4(e) bị coi là tiêu đề (`viet-y-draft-parser-helpers.js`): chỉ nhận đúng ngoặc do mẫu sinh ra `(Tay >3,5–<9 | Chân >2,5–<7)`; `[^0-9]*` sau `Chuẩn I`..`IV` cũng phải hẹp lại theo tên tiểu mục.
5. **Nhẹ:** `TEMP_MULTI_SPLIT_RE` chậm với chuỗi khoảng trắng dài: bỏ `\s*` ở đầu các nhánh vì các vế đã được `trim()`.
6. **Nhẹ:** `isPartlyHidden` (`measure-rows.js`) báo thừa với dòng gộp đã đọc đủ ba số.

Tệp quá 200 dòng thì tách (ví dụ `lib/word-export/viet-y-temp-rows.js`). Comment tiếng Việt, chỉ dữ liệu giả CA-001. Không đọc `node_modules`, không thêm thư viện, không sửa `docs/README.md`, không chạy `npm run build`. Xong khi `npm run lint`, `npm test` đạt hết.
