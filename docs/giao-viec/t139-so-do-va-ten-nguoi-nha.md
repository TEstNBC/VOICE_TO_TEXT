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

## Vòng 2 (sau soát)

Mã vòng 1 đã commit. Mọi câu ở trên phải giữ kết quả. Chỉ sửa các điểm dưới, không viết lại.

1. **Nặng: Mục 1 in ra tên thứ hai và địa chỉ** (`main` không in). Bộ che tên chạy trước, đổi tên đầu thành `[đã ẩn]`, nên `isIdentityLine` trong `lib/word-export/viet-y-inline-fill.js` không còn thấy tên và in cả dòng. Được sửa đúng hàm này: sau nhãn "Người nhà"/"Thân nhân" và từ quan hệ, phần còn lại bắt đầu bằng `[đã ẩn]` thì cũng là dòng định danh, bỏ cả dòng.
   - Ở Mục 1 không được in: `Người nhà: Nguyễn Văn Giả và Trần Thị Giả`; `Người nhà: vợ Trần Thị Giả, con trai Lê Văn Giả`; `Người nhà: Lê Văn Giả (vợ Trần Thị Giả)`; `Người nhà: Nguyễn Văn Giả, thôn Giả Định xã Giả Hòa`; `Người nhà: Nguyễn Thị Kim Tuyến`; và các câu này với `Thân nhân:`, IN HOA.
   - Vẫn in ở Mục 1: `Người nhà: mẹ bị THA`, `Người nhà: COPD, ĐTĐ`.
   - Ca test vòng 1 ở Mục 1 nếu đang mong thấy `Người nhà: [đã ẩn]` thì đổi thành mong không in dòng đó.
2. **Từ quan hệ hai chữ** sau nhãn người nhà (`name-guard-words.js`, `name-guard.js`): `anh trai`, `em trai`, `em gái`, `chị gái`, `con dâu`, `con rể`, `cháu nội`, `cháu ngoại`, `mẹ ruột`, `bố ruột`, `ông nội`, `ông ngoại`, `bà nội`, `bà ngoại`, `mẹ vợ`, `mẹ chồng`, `bố vợ`, `bố chồng`. `Người nhà: anh trai Nguyễn Văn Giả` ra `Người nhà: anh trai [đã ẩn]` ở Mục 2 tới 6, và không lọt tên ở Mục 1.
3. **Tên thứ hai trên cùng dòng** ở Mục 2 tới 6: sau khi đã ẩn một tên đứng sau nhãn người nhà, nếu ngay sau đó là "và", dấu phẩy, chấm phẩy hoặc ngoặc mở (có thể kèm từ quan hệ) rồi tới một tên theo đúng luật nhãn yếu, thì ẩn tiếp tên đó. `Người nhà: vợ Trần Thị Giả, con trai Lê Văn Giả` ra `Người nhà: vợ [đã ẩn], con trai [đã ẩn]`; `Người nhà: Nguyễn Văn Giả và Trần Thị Giả` ra `Người nhà: [đã ẩn] và [đã ẩn]`. Giữ nguyên phần sau ở `Người nhà: Nguyễn Văn Giả, đau đầu 3 ngày`.
4. **"ÔNG" bị hiểu là họ** sau nhãn người nhà: chỉ coi "ông" là họ khi từ sau là "Văn"/"Thị". Giữ nguyên: `NGƯỜI NHÀ: ÔNG THANH TOÁN VIỆN PHÍ`, `NGƯỜI NHÀ: ÔNG BẢO LÃNH VIỆN PHÍ`, `NGƯỜI NHÀ: ÔNG CÔNG NHÂN`. Kết quả của các nhãn cũ (Họ tên, Người bệnh, BN, Tên) không đổi.
5. **Mất số mới** (`otherPersonAfterBpEnd` trong `viet-y-spoken-context.js` và chỗ gọi): sau "huyết áp của mẹ cao/thấp" không kèm số, chỉ chặn mốc tay đứng một mình; mốc có "huyết áp" nói lại thì đọc bình thường.
   - Đủ hai tay: `huyết áp của mẹ cao, huyết áp tay trái 128/82, tay phải 130/84`; `huyết áp bố cao, huyết áp tay trái 128/82, tay phải 130/84`.
   - Vẫn null: `huyết áp của mẹ cao, tay trái 160/100, tay phải 158/98`.
6. **Hai cụm chen giữa** (`skipPulseBefore` trong `viet-y-spoken-bp.js`): bỏ qua tối đa 3 cụm liền nhau, kể cả có dấu phẩy giữa các cụm. Nhận thêm `mạch đều 78`, `mạch 78 không đều`, `nhịp thở 18`. Không ra số sai tay: `Huyết áp hôm nay 128/82 mạch 78, SpO2 98 tay trái, 130/84 mạch 78, SpO2 98 tay phải`, kể cả khi đổi trái/phải, phẩy/chấm.

Được sửa thêm `lib/word-export/viet-y-inline-fill.js` (chỉ `isIdentityLine` và `KINSHIP_PREFIX_RE`, cho điểm 1 và 2) và `lib/merge/viet-y-spoken-vitals.js` (chỉ nếu điểm 5 cần). `name-guard.js` đang 195 dòng: cần thì chuyển phần người nhà sang tệp mới `lib/word-export/name-guard-relative.js`. Mỗi tệp dưới 200 dòng.
Test thêm vào `test/t139a-...`, `test/t139b-...`, hoặc tệp mới `test/t139c-vong-2.test.js` nếu quá 200 dòng. Điểm 1 và 2 kiểm qua `exportApprovedCaseDocx`. Các quy định khác và "Xong khi" như trên.
