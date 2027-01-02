# T131d: vòng sửa 2, số nhiệt đúng vùng và không bỏ chữ viết thêm

Chỉ sửa `lib/word-export/badt-*.js`. Test viết sẵn: `test/t131e-so-nhiet-dung-vung.test.js`, KHÔNG sửa nó và các test `t131*` khác. Không sửa `viet-y-draft-parser*.js`, `docs/README.md`. Không đọc `node_modules`, không thêm thư viện.

1. **Số nhiệt vào sai vùng (nặng).** `Lòng bàn tay: 36,2°C | trong chuẩn (bàn chân lạnh hơn)` làm chỗ lòng bàn chân nhận 36,2 thay vì số thật 35,1 ở dòng sau, ở cả 4.1 và B.V.1 (d). Nguyên nhân: dùng `tempRows` của bộ đọc nháp, vốn dò tên vùng trên cả dòng.
   Sửa: trong code BADT, không dùng `tempRows`. Đọc từ các dòng 4d (trừ dòng tham chiếu): vùng xác định bằng NHÃN đầu dòng, phần trước `:`, `=` hoặc `|` đầu tiên, khớp trọn tên vùng (kèm khoảng chuẩn trong ngoặc nếu có). Giá trị và ghi chú lấy từ chính dòng đó. Dòng đầu tiên của vùng có giá trị hợp lệ vào chỗ số, các dòng khác in nguyên văn.
   `Đầu ngón tay: 33,1`, `Đầu ngón chân: 37,3`: không phải vùng nào, in nguyên văn. Nhãn có trái/phải (`Lòng bàn chân phải: 35,2`): được vào chỗ số, đồng thời in nguyên văn cả dòng.
   Tách phần nhiệt ra `lib/word-export/badt-temp.js` để mỗi tệp dưới 200 dòng.
2. **Chữ viết thêm trong `[ngoài chuẩn ...]`** của nhiệt và PI bị xoá. Chỉ bỏ đúng dạng máy sinh: `[ngoài chuẩn < min]`, `[ngoài chuẩn > max]`, hoặc `<`/`>` kèm số. Dạng khác: in nguyên văn cả dòng.
3. **Ngoặc sau tên kinh**: `STD_PI_PAREN_RE` nhận mọi chữ sau "Tay/Chân/Ngón/kế". Chỉ nhận trọn các mẫu do code sinh và mẫu phiếu PI in sẵn (tìm trong `constants.js`, `viet-y-pi-segments.js`, test). Khác thì in nguyên văn cả dòng.
4. **Dòng nhiệt còn mảnh chưa in** (`Trán: | 36,7 | sốt nhẹ`, `Trán = 36,7 | 37,4`): chỉ bỏ dòng nguồn khi mọi mảnh đã có trên form.
5. **Glucose** `118 (mg/dL, chưa quy đổi)`: chỉ bỏ cụm ngoặc đó khi số đã có đơn vị đứng cạnh, nếu không thì lấy `mg/dL` làm đơn vị.
6. **Nhãn "khi đói"**: chỉ bật khi ngữ cảnh của mọi giá trị đúng trọn `(khi đói)` hoặc `(lúc đói)`, có hay không ngoặc.
7. Cờ máy `trong chuẩn` đứng riêng giữa hai dấu `|`, và `[trống]` trong ghi chú: không in ra.
8. Nhãn 2b: bỏ cả `2b/ Đề nghị:` và tiêu đề đầy đủ `(b) Đề nghị / Quý BN quan tâm (...):` trước khi thêm "BN đề nghị: ".

Xong khi `npm run lint`, `npm test` đạt hết. Không chạy `npm run build`. Comment tiếng Việt.
