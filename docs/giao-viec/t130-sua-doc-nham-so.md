# T130 vòng sửa: số đo nghe từ lời nói không được đọc nhầm

T130 đã vào `main` (PR #154). `spokenVitals` mới chỉ là đề xuất, chưa nơi nào trong app dùng. Phải sửa xong trước khi làm nút xác nhận.
Nguyên tắc: **thà bỏ sót còn hơn đề xuất số sai.** Chỗ mơ hồ thì trả `null`.

## Lỗi cần sửa (đã tái hiện bằng `extractVietYClinicalData({ speechText }).spokenVitals`)

| Câu nói | Hiện nay | Phải là |
| --- | --- | --- |
| huyết áp tay trái một trăm hai trên tám mươi | 102/80 | 120/80 |
| huyết áp tay trái một trăm ba lăm trên tám mươi lăm | không nhận | 135/85 |
| huyết áp tay trái một trăm lẻ năm trên bảy mươi | 105/70 | 105/70 (giữ) |
| trán ba mươi sáu hai | 36 | 36,2 |
| trán ba mươi sáu hai bàn chân lạnh | 36 | null |
| trán 36,5 à nhầm 36,8 | 36,5 | 36,8, `changed`, trước là 36,5 |
| huyết áp tay trái 128/82 nhầm 138/82 | 128/82 | 138/82, `changed` |
| trán 36,5, à nhầm, lòng bàn tay 36,2 | trán 36,5 và tay 36,2 | trán null, tay 36,2 |
| huyết áp tay trái 128/82. Lần trước huyết áp tay trái 140/90 | 140/90 | 128/82, không `changed` |
| lần trước huyết áp tay trái 140/90, hôm nay huyết áp tay trái 128/82 | 128/82, báo đổi từ 140/90 | 128/82, không `changed` |
| hôm qua huyết áp tay trái 140/90 | 140/90 | null |
| dặn nếu trán 38,5 thì uống hạ sốt | 38,5 | null |
| nếu huyết áp tay trái 180/110 thì đi viện | 180/110 | null |
| sẹo trán 35 mm; đau trán 36 tiếng; trán 40 phần trăm | nhận là nhiệt độ | null |
| huyết áp tay trái tay phải 130 trên 84 | gán cả hai tay | cả hai null |
| huyết áp tay trái và tay phải 130 trên 84 | gán tay phải | cả hai null |
| huyết áp tay trái 128/82mmHg; trán 36,5độ (viết liền) | không nhận | 128/82; 36,5 |

## Thiết kế đã chốt

1. **Số bằng chữ** (`viet-y-spoken-number.js`): sau "trăm", một chữ số đứng liền, không có "lẻ"/"linh" và không có "mươi" theo sau, là hàng chục: "một trăm hai" = 120. Theo sau nó là một chữ số nữa (kể cả mốt, tư, lăm) thì là hàng đơn vị: "một trăm ba lăm" = 135. "một trăm hai mươi tám" vẫn là 128.
2. **Phần lẻ không có chữ "độ"**: số bằng chữ từ 34 tới 42 mà ngay sau là một chữ số bằng chữ thì đọc là phần lẻ, theo đúng điều kiện `AFTER_FRACTION_OK` đang có. Không thỏa thì trả null, không trả phần nguyên.
3. **Nói lại**: cụm nhận là "nhầm", "à nhầm", "nói nhầm", "đọc nhầm", "nói lại", "đọc lại", "sửa lại", "đính chính", có thể kèm "xin lỗi", "à", "ờ" phía trước. Chỉ tính khi cụm đứng ngay sau số vừa nhận (tối đa 3 từ đệm ở giữa). "uống nhầm thuốc" không phải nói lại.
   - Sau cụm là số đọc được, không nêu vị trí: thay số của chỉ số vừa nhận, `changed` và `previous` đúng.
   - Sau cụm là cùng vị trí đo và số: như nói lại hiện nay.
   - Sau cụm là vị trí khác, hoặc không đọc được số: chỉ số vừa nhận thành null.
4. **Số cũ**: trong 12 từ trước vị trí đo, cùng câu, có "lần trước", "hôm qua", "hôm trước", "hôm kia", "tuần trước", "tháng trước", "năm ngoái", "trước đây", "đợt trước" thì bỏ số đó. Từ "hôm nay", "bây giờ", "hiện tại", "lúc này", "nay" đứng sau cụm số cũ thì nhận lại bình thường. Cụm số cũ nằm giữa vị trí đo và số cũng bỏ.
5. **Câu điều kiện, lời dặn**: trong 12 từ trước vị trí đo, cùng câu, có "nếu", "khi nào", "hễ", "lỡ", "dặn" thì bỏ số đó. Dấu chấm kết thúc hiệu lực; dấu phẩy thì không.
6. **Đơn vị khác**: nhiệt độ bị loại khi sau số là mm, cm, milimét, tiếng, giây, phần (trăm), %, cùng các đơn vị đang có. Huyết áp vẫn nhận "mmHg", "mm Hg", "milimét thủy ngân".
7. **Hai tay nói liền nhau**: hai nhãn tay đứng liền, chỉ cách nhau bằng "và", "với", "," hoặc không có gì, rồi mới tới số: không gán cho tay nào. "tay trái chưa đo, tay phải 128/82" vẫn nhận tay phải.
8. **Đơn vị viết liền** với số (`128/82mmHg`, `36,5độ`, `36,5°C`): tách ra trước khi đọc.

## Được sửa
- `lib/merge/viet-y-spoken-vitals.js`, `lib/merge/viet-y-spoken-number.js`. Nếu một tệp sắp quá 200 dòng thì tách thêm `lib/merge/viet-y-spoken-context.js` (nói lại, số cũ, điều kiện).
- Mới: `test/t130b-doc-dung-so.test.js`.

## Không làm
- Không sửa bộ đọc ghi chú khác, `viet-y-extractor.js`, giao diện, `lib/measures/`, test đang có, tài liệu trong `docs/`.
- Không nối vào giao diện, không log lời nói hay số đo, không gửi đi đâu, không thêm thư viện.
- Regex không được lồng lặp gây chậm. Nếu một test đang có mâu thuẫn với thiết kế này thì dừng và báo, không sửa test.

## Test bắt buộc (dữ liệu giả, tệp mới)
1. Mọi dòng của bảng lỗi ở trên, gọi qua `extractVietYClinicalData`.
2. Câu đúng không bị bỏ nhầm: "uống nhầm thuốc, trán 36,5" ra 36,5; "trán 36,5 bệnh nhân uống nhầm thuốc" ra 36,5; "nếu mệt thì nghỉ. Trán 36,5" ra 36,5; "huyết áp tay trái 128 trên 82, tay phải 130 trên 84" ra đủ hai tay; "trán 36 độ rưỡi" ra 36,5; "lòng bàn tay 36 độ 2" ra 36,2.
3. Nói lại hai lần liên tiếp lấy số cuối, `previous` là số ngay trước đó.
4. Số bằng chữ: 100, 105, 110, 115, 120, 125, 128, 130, 135, 140 với mọi cách đọc thường gặp.
5. Câu dài 20.000 từ chạy xong dưới 2 giây.

## Xong khi
- Mỗi dòng "Hiện nay" sai ở bảng trên phải đỏ với code cũ, xanh với code mới; test T130 cũ vẫn xanh.
- `npm run lint`, `npm test`, `npm run build` đạt. Máy đang chạy nhiều việc: nếu chỉ test đo tốc độ hoặc test hẹn giờ cũ đỏ thì chạy lại một lần và ghi rõ trong báo cáo.
- Mỗi tệp dưới 200 dòng, comment tiếng Việt ở chỗ quan trọng.

Chỉ chạy các lệnh được phép: `git status --short`, `git diff`, `git diff --stat`, `git log --oneline -5`, `git branch --show-current`, `npm run lint`, `npm test`, `npm run build`. Không commit, không push. Không gọi `codex_delegate`. Không đọc `.env*` và `node_modules`.

Báo cáo cuối bằng tiếng Việt: tệp đã sửa, kết quả lint, test, build, việc chưa làm được.

## Vòng 2 (sau soát độc lập)

17 dòng trong bảng lỗi đã đúng, giữ nguyên. Mã vòng 1 đang nằm chưa commit trong thư mục làm việc: sửa tiếp trên đó, không làm lại từ đầu. Nguyên tắc không đổi: thà không ra số còn hơn ra số sai.

### Phải sửa
1. **Số của chỉ số khác đè lên số đúng** (`findFollowingCorrection` trong `viet-y-spoken-context.js`). Giữa số vừa nhận và cụm nói lại chỉ được qua từ đệm trong danh sách cố định ("độ", "c", "nhé", "ạ", "ấy", "à", "ờ", "ừ", "xin", "lỗi", "tôi", "em", "để", "bị"). Gặp số hoặc từ khác thì dừng, giữ nguyên số đang có. Mọi câu sau phải giữ số đầu:
   - `trán 36,5, nách 37 à nhầm 37,5`; `trán 36,5, cân nặng 45 à nhầm 42`; `trán 36,5. Tuổi ghi nhầm 38`; `trán 36,5, mẹ cho nhầm 40 giọt`; `trán 36,5, hôm qua 38,5 à nhầm 38,8`; `trán 36,5, SpO2 98 à nhầm 97`
   - `huyết áp tay trái 128/82, lần trước đọc nhầm 140/90`; `huyết áp tay trái 128/82, mẹ 160/100 à nhầm 150/100`; `huyết áp tay trái 128/82, ở nhà 150/90 à nhầm 160/90`; `huyết áp tay trái 128/82, mạch 78 à nhầm 88`
2. **Vị trí nói sau số sửa**. Ngay sau số sửa (cho phép "là", "ở") là vị trí khác và sau vị trí đó không có số riêng thì vị trí đang xét trả null, không gán sang chỗ khác:
   - `huyết áp tay trái 128/82 à nhầm 138/82 tay phải`: tay trái null.
   - `trán 36,5 à nhầm 36,2 lòng bàn tay`: trán null.
   - `trán 36,5 à nhầm 36,8, lòng bàn tay 36,2`: trán 36,8 và lòng bàn tay 36,2.
3. **Chữ viết liền với số** (`tokenize`). Chỉ tách các đơn vị biết rõ: độ, °, °C, ℃, %, mmHg, và các đơn vị đã có trong danh sách loại. Chữ lạ dính liền (`35li`, `36nốt`, `36mũi`, `36p`, `36h30`, `40microgam`) thì null như trước. `36°5`, `36°C5`, `36°rưỡi` ra 36,5 hoặc null, không được ra 36.
4. **Mất số khi máy tự chấm câu**. Thấy "huyết áp" hoặc "ha" thì nhớ mốc dù chưa có nhãn tay. `Đo huyết áp, tay trái 128/82, tay phải 130/84` và `Huyết áp. Tay trái 128/82. Tay phải 130/84.` phải ra đủ hai tay; `tay trái, huyết áp 128/82` ra 128/82.
5. **Số của người khác, số cũ, lời dặn**. Trong cửa sổ cùng câu trước vị trí đo, có các cụm sau thì không lấy số:
   - người khác: "mẹ", "bố", "ba" chỉ khi đi với "bệnh nhân" hoặc "của", "vợ", "chồng", "người nhà". Chú ý "ba" còn là số 3 và "bố", "mẹ" có thể chỉ kể chuyện: nếu sau cụm đó, cùng câu, có "bệnh nhân" hoặc "hôm nay" đứng lại làm chủ ngữ thì vẫn lấy số.
   - số cũ: thêm "ở nhà", "tối qua", "đêm qua", "sáng qua", "chiều qua", "tuần rồi", "tháng rồi", "hồi trước", "lần khám trước". Giữ luật có "hôm nay", "bây giờ", "hiện tại" đứng sau thì vẫn lấy.
   - số cũ đứng ngay sau số, cùng vế: `huyết áp tay trái 140/90 hôm qua` ra null.
   - lời dặn: "mục tiêu"; "khi" đứng ngay trước vị trí đo; "thì" đứng ngay sau số.
6. **Cách sửa lời khác**: "không phải", "à không", "sai rồi" đứng ngay sau số và theo sau là số hợp lệ cùng loại thì lấy số mới. `trán 38,5 phải không` không phải là sửa lời, cũng không được thành số mới: trả null. `trán 36,5 không phải sốt` giữ 36,5.
7. **Cụm "đọc lại", "nói lại" không kèm số mới** thì giữ số đang có (`trán 36,5, bác sĩ đọc lại cho đúng`). Riêng "nhầm" đứng sát số mà không có số mới thì null như cũ.
8. "lẻ"/"linh" mà sau đó không đọc được chữ số thì cả số đó null. Bỏ `hasOldPhraseInRange` nếu không bao giờ đúng; `consecutiveHandEnd` chỉ gọi một lần.

### Test
Thêm vào `test/t130b-doc-dung-so.test.js`, hoặc tệp mới `test/t130c-noi-lai-va-ngu-canh.test.js` nếu tệp cũ vượt 200 dòng: mỗi câu nêu trên một ca, và ca chống hỏng lại cho 17 dòng cũ. Các quy định khác, tệp được sửa và mục "Xong khi" như trên. Mỗi tệp dưới 200 dòng; cần thì tách thêm một tệp `lib/merge/viet-y-spoken-correction.js`.
Nếu một điểm trên mâu thuẫn với test đang có thì dừng và báo, không sửa test.

## Vòng 3 (vòng cuối)

Mọi câu ở vòng 1 và 2 đã đúng, giữ nguyên, trừ điểm 2 dưới đây. Sửa tiếp trên mã đang có. Sửa ít nhất có thể, không viết lại. Khi phân vân thì trả null.

1. **Số nói trước, tên tay nói sau** (`viet-y-spoken-vitals.js`, lỗi do vòng 2). `Huyết áp 128/82 tay trái, 130/84 tay phải` đang ra tay trái 130/84, tức là nhầm tay. Mốc "huyết áp" chưa có nhãn tay chỉ được nhớ khi sau nó (qua từ đệm) **không** có ngay một số huyết áp. Các câu sau trả null cả hai tay: câu trên; `Huyết áp: 128/82 tay trái. 130/84 tay phải.`; `Đo huyết áp 128/82 ở tay trái, 130/84 ở tay phải`; `huyết áp 128/82 bên trái, 130/84 bên phải`; `huyết áp 128/82 tay phải, 130/84 tay trái`; và câu đọc bằng chữ `huyết áp một trăm hai tám trên tám hai tay trái, một trăm ba mươi trên tám tư tay phải`. Câu `Đo huyết áp, tay trái 128/82, tay phải 130/84` vẫn ra đủ hai tay.
2. **"không phải" + số** (thay cho điểm 6 của vòng 2): mơ hồ, nên trả **null**. `trán 36,5, không phải 38,5` ra null; `huyết áp tay trái 128/82, không phải 140/90 như lần trước` ra null. "à không" và "sai rồi" vẫn lấy số mới. `trán 36,5 không phải sốt` vẫn giữ 36,5. Được sửa đúng các dòng test về "không phải" + số trong `test/t130c-noi-lai-va-ngu-canh.test.js`.
3. **Số sửa lại cũng phải qua kiểm sau số** (`isPostNumberInvalid`), ở mọi nhánh trong `viet-y-spoken-correction.js`. Không hợp lệ thì null: `trán 36,5 à nhầm 38,5 hôm qua`; `huyết áp tay trái 128/82 à nhầm 138/82 hôm qua`; `trán 36,5 à nhầm 38,5 thì uống hạ sốt`; `trán 36,5 nhầm 36,8 phải không`.
4. **Cụm số cũ kẹp giữa hai số, không có dấu phẩy**: bỏ số đứng trước cụm đó. `trán 38,5 tối qua trán 36,5 hôm nay` ra 36,5 hoặc null, không được ra 38,5; `huyết áp tay trái 150/90 hôm qua tay trái 128/82 hôm nay` ra 128/82 hoặc null.
5. **Câu thường gặp bị mất số**, phải đọc lại được:
   - thời gian bệnh: `đau đầu hai tháng rồi, huyết áp tay trái 128/82`; `mất ngủ ba tuần rồi, trán 36,5`; `đau 3 tháng rồi, trán 36,5`. Có số ngay trước "tháng rồi", "tuần rồi" thì không phải số cũ.
   - người nhà chỉ đi cùng: `mẹ đưa cháu đến khám, trán 38,2`; `bệnh nhân được người nhà đưa đến, huyết áp tay trái 128/82, tay phải 130/84`; `bệnh nhân đi cùng vợ, trán 36,5`; `bệnh nhân đã có chồng, huyết áp tay trái 128/82`. Chỉ coi là số của người nhà khi từ chỉ người nhà đứng liền trước vị trí đo, chỉ cách bởi từ đệm như "bệnh nhân", "của", "cháu", "em", "đo", "có", "thì", "bị", "là", "hôm nay". Vẫn phải null: `mẹ bệnh nhân huyết áp tay trái 160/100`; `vợ đo huyết áp tay trái 150/90`; `mẹ hôm nay huyết áp tay trái 160/100`.
   - "ba" là số: trước "ba" là "thứ", "lần", "độ" hoặc một số thì không phải người: `ngày thứ ba của bệnh, trán 36,5`.
   - `Tay trái. Huyết áp 128/82.` ra 128/82.
   - `huyết áp tay trái 128/82 thì tay phải 130/84` ra đủ hai tay ("thì" theo sau là vị trí đo khác không phải lời dặn).
   - `trán 36,5C`, `trán 36,5oC` ra 36,5.
6. **"nhầm" kèm số cùng loại mà giữa chừng có từ đệm lạ nhưng không có số hay vị trí đo khác** (tối đa 3 từ): trả null thay vì giữ số cũ, ví dụ `trán 36,5 dạ nhầm 36,8`. Câu có chỉ số khác chen giữa (`trán 36,5, nách 37 à nhầm 37,5`) vẫn giữ 36,5 như vòng 2. Nếu điểm này làm hỏng câu nào của vòng 2 thì bỏ điểm này và ghi vào báo cáo.

Test: tệp mới `test/t130d-vong-3.test.js`, mỗi câu trên một ca, thêm `160 trên một trăm lẻ mười` và `160 trên một trăm linh` (có "huyết áp tay trái" đứng trước) ra null. Mỗi tệp dưới 200 dòng: `viet-y-spoken-vitals.js` đang 191 dòng, cần thì chuyển bớt hàm sang tệp khác. Các quy định khác và mục "Xong khi" như trên.

## Vòng 4 (vòng hẹp, người dùng đã duyệt thêm)

Mã vòng 3 nằm chưa commit trong thư mục làm việc. Chỉ sửa đúng 4 điểm dưới, không viết lại, không sửa chỗ khác. Mọi câu ở vòng 1 đến 3 phải giữ kết quả. Phân vân thì trả null.

1. **Nhầm tay khi số nói trước tên tay** (`viet-y-spoken-vitals.js`). Thêm hai luật:
   - (a) Ở mốc tay mà ngay trước tên tay không phải là "huyết áp"/"ha" (kể cả dạng `tay trái, huyết áp ...`): nếu liền trước mốc (bỏ qua từ đệm "ở", "bên", "đo", "là" và dấu phẩy/chấm) là một số huyết áp chưa tay nào nhận, thì số đó có thể là của tay này. Không đọc số phía sau cho tay này: trả null.
   - (b) Sau khi đọc số cho một tay, nếu cùng vế (không có dấu phẩy/chấm) ngay sau số là tên tay kia và tay kia không có số riêng phía sau, thì tay đang xét trả null, và tay kia cũng không nhận số đó.
   - Không được ra số sai tay (null hoặc đúng tay đều được): `Huyết áp hôm nay 128/82 tay trái, 130/84 tay phải`; `Huyết áp 128/82 tay trái, huyết áp 130/84 tay phải`; `Huyết áp của bệnh nhân 128/82 tay trái, 130/84 tay phải`; `huyết áp đo lần này 128/82 bên trái, 130/84 bên phải`; và các câu trên khi đổi trái với phải, khi dùng dấu chấm thay dấu phẩy, khi đọc số bằng chữ.
   - Phải ra đủ hai tay: `huyết áp tay trái 128/82 tay phải 130/84`; `huyết áp tay trái 128/82, tay phải 130/84`; `Đo huyết áp, tay trái 128/82, tay phải 130/84`; `Huyết áp. Tay trái 128/82. Tay phải 130/84.`; `huyết áp tay trái 128/82 thì tay phải 130/84`.
   - `huyết áp tay trái 128/82, tay phải chưa đo`: tay trái 128/82, tay phải null.
2. **Chữ số đọc rút gọn** (`viet-y-spoken-number.js`). "ba bốn", "ba năm" không được hiểu là 34, 35. Hai chữ số rút gọn mà theo sau là "mươi" thì cả số null: `huyết áp tay trái 120 trên bảy tám mươi` ra null. Giữ `tám hai`, `tám lăm`, `tám tư`, `ba sáu`, `ba bảy`. Các câu `trán ba bốn` và `trán ba năm` ra null.
3. **Người nhà đo cả hai tay** (`viet-y-spoken-context.js`). Khi một tay bị bỏ vì là số của người nhà thì tay nối tiếp trong cùng câu cũng bỏ: `mẹ bệnh nhân huyết áp tay trái 160/100, tay phải 158/98` ra null cả hai. Sang câu mới, hoặc có "bệnh nhân"/"hôm nay" đứng lại làm chủ ngữ, thì đọc bình thường: `mẹ huyết áp tay trái 160/100. Bệnh nhân huyết áp tay trái 128/82` ra 128/82.
4. **Từ đệm khi nói lại** (`viet-y-spoken-correction.js`, khoảng dòng 89). Chỗ tìm vị trí nói sau số sửa cho phép thêm "của", "bên": `huyết áp tay trái 128/82 à nhầm 138/82 của tay phải` ra tay trái null, tay phải không nhận 138/82.

Test: tệp mới `test/t130e-vong-4.test.js`, mỗi câu trên một ca; điểm 1 chạy vòng lặp đổi trái/phải, dấu phẩy/chấm, số/chữ. Tệp `viet-y-spoken-vitals.js` sắp 200 dòng: cần thì chuyển bớt hàm đọc huyết áp sang `lib/merge/viet-y-spoken-bp.js`. Mỗi tệp dưới 200 dòng. Các quy định khác và mục "Xong khi" như trên.

## Vòng 5 (rất hẹp, người dùng đã duyệt thêm)

Mã vòng 4 đã commit. Chỉ sửa đúng các điểm dưới trong `lib/merge/viet-y-spoken-*.js` và thêm một tệp test. Không viết lại. Mọi câu ở vòng 1 đến 4 phải giữ kết quả, không sửa test cũ. Phân vân thì trả null.

1. **Số nói trước, tên tay nói sau, có từ đệm khác hoặc có mạch chen giữa** (`viet-y-spoken-bp.js`, `hasUnclaimedBpBefore` và chỗ gọi). Không được ra số sai tay, null hoặc đúng tay đều được:
   - `Huyết áp hôm nay 128/82 cánh tay trái, 130/84 cánh tay phải`; cùng câu với `của tay`, `cho tay`, `với tay`, `ở cánh tay`, `bên cánh tay`, `của cánh tay`.
   - `Huyết áp 128/82 mạch 78 tay trái, 130/84 mạch 80 tay phải`; cùng câu với `nhịp tim 78`, `mạch 78 lần/phút`.
   - Chạy vòng lặp đổi trái/phải, dấu phẩy/chấm, số/chữ cho các câu trên.
   - Vẫn phải ra đủ hai tay: `huyết áp cánh tay trái 128/82, cánh tay phải 130/84`; `huyết áp tay trái 128/82 mạch 78, tay phải 130/84 mạch 80`; `huyết áp tay trái 128/82, mạch 78, tay phải 130/84`. Nếu câu nào trong ba câu này ở mã hiện tại đã ra null thì giữ null và ghi vào báo cáo.
2. **Tiền sử của người nhà làm mất số của bệnh nhân** (`viet-y-spoken-context.js`). "huyết áp" của người nhà mà sau đó là "cao" hoặc "thấp", không có số, là tiền sử: không kéo sang vị trí đo phía sau. Phải ra đủ hai tay: `mẹ bị huyết áp cao, huyết áp tay trái 128/82, tay phải 130/84`; `bố có huyết áp cao, huyết áp tay trái 128/82, tay phải 130/84`; `mẹ huyết áp thấp, huyết áp tay trái 128/82`.
   - Vẫn null cả hai: `mẹ bệnh nhân huyết áp tay trái 160/100, tay phải 158/98`; `mẹ bị huyết áp cao tay trái 160/100, tay phải 158/98`.
   - `huyết áp của mẹ bệnh nhân, tay trái 160/100` ra null.
3. **`huyết áp tay trái 128/82 tay phải, 130/84`** (`trailingOtherHandEnd`): dấu phẩy đứng giữa tên tay và số của nó. Ra đủ hai tay, tay trái 128/82, tay phải 130/84. Không được làm hỏng luật 1(b) của vòng 4. Nếu mâu thuẫn thì giữ null và ghi vào báo cáo.
4. **`bàn tay ba sáu nốt`** không được ra 36: trả null. `bàn tay 36,5` và `bàn tay ba sáu phẩy năm` giữ kết quả hiện tại.
5. **Tốc độ**: `isContinuedOtherPerson` chỉ quét tối đa 40 từ trước vị trí đo; xa hơn thì coi như không nối tiếp. Thêm ca test chuỗi khoảng 60.000 ký tự lặp `mẹ huyết áp tay trái 160/100, ` chạy dưới 2 giây.

Test: tệp mới `test/t130f-vong-5.test.js`, mỗi câu trên một ca. Mỗi tệp dưới 200 dòng. Các quy định khác và mục "Xong khi" như trên. Không commit, không push.
