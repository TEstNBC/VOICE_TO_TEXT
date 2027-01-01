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
