# T139: ba lỗi nhỏ còn lại của số đo nghe từ mic và tên người nhà

Nhánh: `t139-so-do-va-ten-nguoi-nha`, cắt từ `main` **sau khi PR #162 và #163 đã merge**.
Chỉ dùng dữ liệu giả. Sửa ít nhất có thể, không viết lại. Mọi test cũ phải giữ nguyên và xanh.

## Lỗi 1: nhầm tay khi có "mạch … lần một phút" chen giữa
Tệp `lib/merge/viet-y-spoken-bp.js`, hàm `skipPulseBefore`.

- `Huyết áp hôm nay 128/82 mạch 78 lần một phút tay trái, 130/84 mạch 80 lần một phút tay phải` đang ghi 130/84 vào tay trái.
- Cần: không ra số sai tay. Để trống hoặc đúng tay đều được.
- Làm tương tự với: `lần mỗi phút`, `lần trên phút`, `mạch 78 đều`, `nhịp 78`, `SpO2 98`, `phía tay trái`, `ở tay bên trái`.
- Test chạy vòng lặp đổi trái/phải, dấu phẩy/chấm, số/chữ, có và không có "hôm nay".
- Vẫn phải đủ hai tay: `huyết áp tay trái 128/82 mạch 78 lần một phút, tay phải 130/84 mạch 80 lần một phút`.

## Lỗi 2: tiền sử của người nhà làm mất số của bệnh nhân
Tệp `lib/merge/viet-y-spoken-context.js`, hàm `isBpHistory`. Chữ "năm" đang bị hiểu là số 5, và gặp số nào cũng thôi coi là tiền sử.

- Cách sửa: chỉ thôi coi là tiền sử khi trong cùng vế có tên tay hoặc một số huyết áp đọc được (dạng 160/100, "160 trên 100").
- Phải đọc đủ hai tay (128/82 và 130/84) ở câu `mẹ bị huyết áp cao <X>, huyết áp tay trái 128/82, tay phải 130/84`, với X là: `nhiều năm`, `10 năm`, `từ năm 2010`, `và tiểu đường type 2`.
- Vẫn phải để trống cả hai tay:
  - `mẹ bị huyết áp cao tay trái 160/100, tay phải 158/98`
  - `mẹ bệnh nhân huyết áp tay trái 160/100, tay phải 158/98`
  - `huyết áp của mẹ cao, tay trái 160/100, tay phải 158/98` (hiện đang ra số của mẹ)

## Lỗi 3: tên sau "Người nhà" còn ra file Word và màn hình xem trước
Tệp `lib/word-export/name-guard.js` và `name-guard-words.js`.

- Thêm nhãn **yếu** (cùng luật với "Người bệnh"): `Người nhà`, `Thân nhân`, `Người thân`, `Người đưa đến`, `Người liên hệ`.
- Sau các nhãn này cho phép một từ chỉ quan hệ đứng trước tên: con trai, con gái, con, vợ, chồng, mẹ, bố, ba, cha, anh, chị, em, cháu, ông, bà. Giữ nguyên từ quan hệ, chỉ ẩn tên.
- Phải ẩn tên, giữ chữ còn lại:
  - `Người nhà: Nguyễn Văn Giả` ra `Người nhà: [đã ẩn]`
  - `Người nhà Nguyễn Văn Giả đưa đến` ra `Người nhà [đã ẩn] đưa đến`
  - `Người nhà: con trai Lê Văn Giả đưa đến` ra `Người nhà: con trai [đã ẩn] đưa đến`
  - `Người thân: Lê Thị Giả` ra `Người thân: [đã ẩn]`
- Phải giữ nguyên từng chữ: `Người nhà: mẹ bị THA`, `Người nhà: COPD, ĐTĐ`, `NGƯỜI NHÀ TỪ CHỐI MỔ`, `Người nhà đưa đến vì đau đầu`, `Người nhà: mẹ tăng huyết áp, bố đái tháo đường`.
- Kiểm qua `exportApprovedCaseDocx` ở Mục 2, 4(g), 5, 6, và qua `buildPreviewData`.
- Mục 1 đang có luật riêng ở `lib/word-export/viet-y-inline-fill.js:30-35` (T126f tới T126h): đọc để tham khảo danh sách từ quan hệ, không sửa. Thêm một ca chứng minh ở Mục 1 tên vẫn không lọt và `Người nhà: mẹ bị THA` vẫn in.

Chấp nhận, không làm: câu không có nhãn (`Con trai Lê Văn Giả đưa đến`), nhãn chỉ quan hệ đứng một mình (`Vợ: Trần Thị Giả`), tên trong bảng xét nghiệm, câu `huyết áp tay trái 160/100 là của mẹ`.

## Test
- `test/t139a-so-do-nghe-duoc.test.js` cho lỗi 1, 2; `test/t139b-ten-nguoi-nha.test.js` cho lỗi 3. Mỗi câu nêu trên một ca.
- Chạy test mới với mã cũ trước để chắc nó đỏ, rồi mới sửa.
- Giữ tốc độ: dòng 60.000 ký tự dưới 1 giây.

## Không được
- Sửa tệp ngoài các tệp nêu trên, trừ hai tệp test mới và mục lục `docs/README.md`. Không sửa test cũ. Không thêm thư viện.
- Mỗi tệp dưới 200 dòng. Comment tiếng Việt ở chỗ quan trọng.
- Commit, push, đọc `.env*`, bỏ qua quyền.
- Câu nào mâu thuẫn với test đang có thì dừng ở câu đó và báo.

## Xong khi
`npm run lint`, `npm test`, `npm run build` đạt, chạy lần lượt (không chạy song song, vì có test đo tốc độ). Báo đúng kết quả thật, kể cả phần chưa làm được.
