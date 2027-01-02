# T126h: vòng sửa 3 (cuối), ghi chú có chữ số và chữ viết tắt

Code T126d đến T126g đã có trên nhánh (chưa commit), giữ phần đã đúng, sửa hẹp nhất có thể. Test viết sẵn: `test/t126h-ghi-chu-co-so.test.js`, KHÔNG sửa; `t126d` đến `t126g` vẫn phải đạt.

1. **Nặng: ô nhiệt trống trên màn hình mà Word vẫn in số.** `Trán (36,50–36,90°C): 36,7°C | trong chuẩn (tay run 2 bên)` bị `isValidTempClauseForZone` (`lib/word-export/viet-y-temp-rows.js`) loại vì ghi chú nhắc vùng khác và có chữ số. Chỉ loại vế khi phần giá trị có NHÃN vùng khác kèm `:` hoặc `=` rồi tới số (`Trán: 36,7 Lòng bàn tay: 36,2`). Chữ số trong ghi chú sau `|` hoặc trong ngoặc tròn thì bỏ qua, vẫn nhận số đầu.
2. **Nặng: câu có chữ viết tắt bị coi là tên** (`isIdentityLine`, `lib/word-export/viet-y-inline-fill.js`). `Người nhà: BN THA 10 năm` bị bỏ. Cụm viết hoa TOÀN BỘ chỉ là tên khi chữ đầu là họ thường gặp: NGUYỄN, TRẦN, LÊ, PHẠM, HOÀNG, HUỲNH, PHAN, VŨ, VÕ, ĐẶNG, BÙI, ĐỖ, HỒ, NGÔ, DƯƠNG, LÝ, ĐINH, TRƯƠNG, LƯƠNG, MAI, ĐÀO, TRỊNH, CAO, ĐOÀN, LÂM, TÔ, TẠ, HÀ, THÁI, CHU, CHÂU, QUÁCH. Dạng `Lê Thị Giả` giữ luật hiện tại. Nhận thêm: dấu `-` sau nhãn, `của BN`/`của bệnh nhân` trong nhãn, từ quan hệ `cháu`, `dâu`, `rể`, `con dâu`, `con rể`.
3. **`Tay trái: 36,0` vào chỗ "lòng bàn tay" trong Word** (`ZONE_HEAD_RES`, `lib/word-export/badt-temp.js`): tay trái không phải vùng của bảng, để trống và vẫn in nguyên dòng như các dòng không tách được.

Mỗi tệp dưới 200 dòng, comment tiếng Việt, chỉ dữ liệu giả CA-001. Không đọc `node_modules`, không thêm thư viện, không sửa `docs/README.md`, không chạy `npm run build`. Xong khi `npm run lint`, `npm test` đạt hết.
