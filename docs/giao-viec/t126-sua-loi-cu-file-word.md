# T126 vòng sửa 2: hai lỗi cũ của file Word (lọt tên, mất chữ bác sĩ)

Hai lỗi có từ trước T126, đã tái hiện trên `main` qua `exportApprovedCaseDocx` với dữ liệu giả. Form BADT mới (T131) làm ở nhánh khác và dùng lại bộ đọc nháp, nên phải sửa ở **chỗ dùng chung** (chuẩn bị dữ liệu, bộ đọc nháp), không sửa ở chỗ điền của form cũ.

## Lỗi 1 (bảo mật): tên người lọt vào file Word khi viết không có dấu hai chấm

Các dòng sau ở mục 2(a) hiện in nguyên tên ra Word:
- `Họ tên Nguyễn Văn Giả, đau đầu 3 ngày`
- `Họ và tên Nguyễn Văn Giả`
- `Người bệnh: Nguyễn Văn Giả đau đầu`
- `Tên Nguyễn Văn Giả`
- `NGƯỜI BỆNH NGUYỄN VĂN GIẢ`

### Thiết kế
- Tệp mới `lib/word-export/name-guard.js`, hàm thuần `maskLabeledNames(line)`. Gọi trong `prepareWordTemplateData` (`lib/word-export/template-schema.js`) cho từng dòng nháp, trước khi đọc nháp, nên áp dụng cho mọi mục và cho cả form mới.
- Chỉ thay **phần tên** bằng `[đã ẩn]`, giữ mọi chữ còn lại: dòng đầu ra `Họ tên [đã ẩn], đau đầu 3 ngày`; dòng thứ ba ra `Người bệnh: [đã ẩn] đau đầu`.
- Nhãn nhận: "họ tên", "họ và tên", "tên", "tên bệnh nhân", "tên BN", "tên người bệnh", "bệnh nhân", "người bệnh", "BN", không phân biệt hoa thường; sau nhãn có hoặc không có ":", "=", "là".
- Tên là 2 tới 5 từ liền nhau, mỗi từ viết hoa chữ đầu (hoặc viết hoa toàn bộ khi cả nhãn cũng viết hoa toàn bộ). Dừng ở từ viết thường, số hoặc dấu câu.
- Một từ viết hoa duy nhất thì không coi là tên, trừ nhãn "họ tên", "họ và tên", "tên bệnh nhân", "tên BN", "tên người bệnh".
- Không được ẩn nhầm: `Người bệnh: nam 40 tuổi, đau đầu`, `Bệnh nhân Nam, 40 tuổi`, `BN đau đầu`, `Bệnh nhân Đau đầu từ sáng`, `Tên thuốc Amlodipin`, `Bệnh nhân Tăng huyết áp`, `BN PI thấp`, `Tên xét nghiệm HbA1c`, `NGƯỜI BỆNH ĐAU ĐẦU`. Với nhãn và nội dung đều viết hoa toàn bộ thì chỉ ẩn khi từ đầu là họ người Việt thường gặp; xem và dùng lại danh sách, hàm đang có trong `lib/merge/bare-name-mask.js`, `lib/merge/honorific-name-mask.js` (được thêm `export`, không đổi logic của hai tệp).
- Luật che đang có giữ nguyên, hàm mới chỉ chạy thêm.

## Lỗi 2: mất chữ bác sĩ viết trong hoặc cạnh ngoặc vuông

Các dòng sau bị bỏ cả dòng, không in ra Word:
- `YBS kết luận: [BS điền: tăng huyết áp độ 1]` (mục 4a, 4b, 4c)
- `Bảng Lục bộ: Tả thốn phù [BS điền]` (mục 5)
- `(1)–(10) Định hướng: [BS điền: theo dõi sát]` (mục 6)

Nguyên nhân: `SKIP_YBS_RE` và `SKIP_LINE_PATTERNS` trong `lib/word-export/viet-y-draft-parser-helpers.js`, và `INTENTIONALLY_SKIPPED_RE` trong `lib/auto-draft/word-safe-draft.js`, coi mọi `[BS ...]` là chỗ trống.

### Thiết kế
- Chỉ bỏ dòng khi nó đúng là dòng chờ điền do code sinh. Dùng `isBlankLine` của `lib/word-export/viet-y-placeholder.js` làm luật chung, không viết thêm danh sách cụm giữ chỗ mới.
- Dòng xét nghiệm (`[Nguồn: xét nghiệm]`) và dòng "Mục 7/–12/" do code sinh vẫn bỏ như cũ. Dòng "Mục 7/..." do bác sĩ gõ khác câu code sinh thì giữ.
- Dòng được giữ nằm đúng mục của nó, in ra Word và hiện trên màn hình. Chữ trong ngoặc giữ nguyên và tô vàng theo luật T126.
- Nháp do code sinh, bác sĩ chưa sửa: file Word và màn hình giống hệt hiện nay.

## Được sửa
- `lib/word-export/template-schema.js`, `lib/word-export/viet-y-draft-parser-helpers.js`, `lib/word-export/viet-y-draft-parser.js` (nếu cần), `lib/auto-draft/word-safe-draft.js`; `export` thêm ở hai tệp che tên.
- Mới: `lib/word-export/name-guard.js`, `test/t126d-loi-cu-file-word.test.js`.

## Không làm
- Không sửa `viet-y-*-fill.js`, `viet-y-inline-*.js`, `docx-builder.js`, `lib/word-preview/`, `lib/claude-draft/`, `components/`, test đang có, `docs/`. Nếu không thể giữ dòng mà không sửa tệp điền thì dừng và báo.
- Không log nội dung, không thêm thư viện. Regex không được lồng lặp gây chậm.
- Lỗi ba vùng nhiệt trên một dòng: không làm, vì form mới bỏ bảng nhiệt.
- Nếu một test đang có mâu thuẫn với thiết kế này thì dừng và báo, không sửa test.

## Test bắt buộc (tệp mới, tên giả)
1. Năm dòng ở Lỗi 1, xuất qua `exportApprovedCaseDocx`: `document.xml` không còn "Nguyễn Văn Giả" ở mọi kiểu hoa thường; chữ "đau đầu 3 ngày" còn.
2. Tên ở mục 3, 4(g), 5, 6 cũng bị ẩn.
3. Mọi câu trong danh sách "không được ẩn nhầm" giữ nguyên từng ký tự.
4. Ba dòng ở Lỗi 2 có trong file Word, đúng mục; thử cả 4b, 4c.
5. Nháp mặc định từ `composeVietYDraft`, có và không có dữ liệu: `parseDraftForVietYTemplate` và `toWordSafeDraft` cho kết quả giống hệt trước khi sửa (chốt bằng giá trị mong đợi viết sẵn).
6. Dòng 60.000 ký tự qua `maskLabeledNames` dưới 1 giây.

## Xong khi
- Ca 1, 2, 4 đỏ với code cũ và xanh với code mới.
- `npm run lint`, `npm test`, `npm run build` đạt. Máy đang chạy nhiều việc: nếu chỉ test đo tốc độ hoặc test hẹn giờ cũ đỏ thì chạy lại một lần và ghi rõ trong báo cáo.
- Mỗi tệp dưới 200 dòng, comment tiếng Việt ở chỗ quan trọng.

Chỉ chạy các lệnh được phép: `git status --short`, `git diff`, `git diff --stat`, `git log --oneline -5`, `git branch --show-current`, `npm run lint`, `npm test`, `npm run build`. Không commit, không push. Không gọi `codex_delegate`. Không đọc `.env*` và `node_modules`.

Báo cáo cuối bằng tiếng Việt: tệp đã sửa, kết quả lint, test, build, việc chưa làm được.

## Vòng 2 (sau soát độc lập)

Lỗi 2 (chữ trong ngoặc vuông) đã đúng, giữ nguyên. Lỗi 1 ẩn nhầm nhiều câu lâm sàng và còn lọt tên IN HOA. Mã vòng 1 nằm chưa commit trong thư mục làm việc: sửa tiếp trên đó. Mục này **thay cho** phần thiết kế Lỗi 1 ở chỗ mâu thuẫn.

### 1. Luật che tên mới (`lib/word-export/name-guard.js`)
Chia nhãn làm hai loại; cả hai đều không phụ thuộc nhãn viết hoa hay thường.
- **Nhãn mạnh**: "họ tên", "họ và tên" (có thể kèm "bệnh nhân", "người bệnh", "BN"), "tên bệnh nhân", "tên người bệnh", "tên BN". Ẩn 1 tới 6 từ viết hoa (Hoa Chữ Đầu hoặc IN HOA), kể cả họ hiếm, trừ khi từ đầu là từ lâm sàng hoặc từ phủ định ("Không", "Chưa", "Đau"...).
- **Nhãn yếu**: "tên", "người bệnh", "bệnh nhân", "BN". Chỉ ẩn khi có từ 2 từ, từ đầu là họ người Việt **so có dấu** (HỒ khác HO, LÝ khác LY, TRẦN khác TRÁN) và không từ nào trong cụm là từ lâm sàng. Tên nước ngoài hoặc họ hiếm sau nhãn yếu thì không ẩn (chấp nhận).
- Danh sách họ có dấu và danh sách từ lâm sàng đặt trong tệp mới `lib/word-export/name-guard-words.js`. Họ trùng từ thường (Cao, Lý, Từ, Đào, Đồng, Mai, Thái, Tô, Tạ...) vẫn có trong danh sách họ; câu như "CAO HUYẾT ÁP", "LÝ DO KHÁM", "TỪ CHỐI THUỐC" được giữ nhờ danh sách từ lâm sàng.
- Cụm tên dừng trước từ lâm sàng: `Người bệnh Nguyễn Văn Giả Đau đầu` ra `Người bệnh [đã ẩn] Đau đầu`. Chữ cái đơn ở giữa ("Lê Thị Ý Nhi", "Nguyễn V. Giả") và gạch nối ("Nguyễn Văn-Giả") thuộc tên. Không để sót phần đuôi viết hoa của tên ngay sau `[đã ẩn]`.
- Dấu ngăn sau nhãn: thêm gạch ngang, ngoặc tròn, ngoặc vuông, nháy, và khoảng trắng Unicode (U+00A0, U+202F, U+2003, U+200B). Cho một từ xưng hô chen giữa: "nam", "nữ", "ông", "bà", "anh", "chị", "cô", "chú", "bác", "em", "cháu".

### 2. Câu phải giữ nguyên từng ký tự qua `maskLabeledNames`
`NGƯỜI BỆNH CAO HUYẾT ÁP`, `BN TIỀN SỬ THA`, `BN HO KHAN 3 ngày`, `BN HO RA MÁU`, `BN UNG THƯ PHỔI`, `BN THỞ KHÓ`, `BN THAI KỲ`, `BN ĐÔNG MÁU KÉM`, `BN TỪ CHỐI THUỐC`, `BN ĐO HA`, `BN TIỀN ĐÌNH`, `NGƯỜI BỆNH THIẾU MÁU`, `BN LÝ DO KHÁM`, `Người bệnh Tăng Huyết Áp`, `Người bệnh: Đái Tháo Đường type 2`, `Người bệnh: Đau Đầu, Chóng Mặt`, `Người bệnh Helicobacter Pylori dương tính`, `Người bệnh Mạch Trầm Nhược`, `Người bệnh Cao Tuổi`, `Tên: Panadol Extra 2 viên`, `Tên Amlodipin Stada 5mg`, `Tên Thuốc Amlodipin`, `Tên Huyệt Hợp Cốc`, `Tên: Túc Tam Lý`, `Tên: Đương Quy`, `Họ tên Không có`, `Họ tên Chưa rõ`, `Tên người bệnh Đau đầu 3 ngày`, và các câu ở danh sách cũ.

### 3. Câu phải ẩn hết tên
`Họ tên NGUYỄN VĂN GIẢ, đau đầu`, `Người bệnh: NGUYỄN VĂN GIẢ`, `Tên BN ĐỖ ĐÌNH ĐẠT`, `Họ và tên bệnh nhân NGUYỄN VĂN GIẢ`, `BN HỒ VĂN GIẢ`, `BN CAO VĂN GIẢ`, `BN LÝ THỊ GIẢ`, `Họ tên Lê Thị Ý Nhi`, `Họ tên Nguyễn Văn-Giả`, `Họ tên Nguyễn V. Giả`, `Họ tên (Nguyễn Văn Giả)`, `Người bệnh - Nguyễn Văn Giả`, `Tên "Nguyễn Văn Giả"`, `Người bệnh nam Nguyễn Văn Giả`, `Người bệnh ông Nguyễn Văn Giả`, `HỌ TÊN LAN`, `Họ tên Y Blô Niê`, tên 6 từ, và năm dòng ở Lỗi 1.

### 4. Màn hình xem trước phải giống Word
`lib/word-preview/preview-data.js` chỉ gọi `maskResidualPii`. Gọi thêm `maskLabeledNames` đúng như `template-schema.js`, để bác sĩ thấy trước chỗ bị ẩn. Được sửa đúng tệp này, không sửa tệp khác trong `lib/word-preview/`.

### 5. Mục 5 còn bỏ một dòng
`Bảng Lục bộ (Tả thốn phù): [BS điền]` phải in ra. Trong `lib/word-export/viet-y-placeholder.js`, nhãn "Bảng Lục bộ" chỉ nhận không có ngoặc hoặc đúng `(Thốn – Quan – Xích Trái/Phải)`. Được sửa đúng nhãn này.

### 6. Test cũ
Được sửa `test/viet-y-draft-parser-helpers.test.js`, chỉ khối "SKIP_YBS_RE và SKIP_LINE_PATTERNS": chuyển sang `shouldSkipDraftLine(bucket, line)`.
- Vẫn bỏ: `YBS kết luận: [BS điền]` (4a, 4b, 4c), `Glucose tăng nhẹ [Nguồn: xét nghiệm]` (sec3Notes), và thêm ba dòng code sinh thật: `Bảng Lục bộ (Thốn – Quan – Xích Trái/Phải): [BS điền]`, `(1)–(10) Định hướng & chỉ định điều trị: [BS điền khi duyệt & xuất Word]`, `Mục 7/–12/ Phác đồ & hướng dẫn chuẩn Phòng khám Việt Y: [ghép khung chuẩn khi xuất Word]`.
- Đổi từ bỏ sang giữ (chữ bác sĩ): `- YBS kết luận: [BS tự điền]`, `• YBS nhận định = [BS ghi sau]`, `- Bảng Lục bộ mạch: [BS tự điền]`, `- (1) – (10) ghi chú: [BS điền]`, `Mục 7/ - 12/ do bác sĩ điền sau`.
- Các dòng đang mong đợi giữ thì không đổi.

### Test
Thêm `test/t126e-che-ten.test.js` cho mục 1 tới 5; có một ca chứng minh chữ xem trước và chữ trong Word bị ẩn giống nhau. Giữ test tốc độ 60.000 ký tự. Các quy định khác và mục "Xong khi" như trên; mỗi tệp dưới 200 dòng.

## Vòng 3 (vòng cuối)

Mọi câu ở vòng 2 đã đúng và phải giữ đúng. Chỉ sửa bộ che tên (`name-guard.js`, `name-guard-words.js`) và `test/t126e-che-ten.test.js`; không đụng các phần khác. Từ dưới đây so **có dấu**, không phân biệt hoa thường.

1. **Họ trùng từ thường** (chỉ với nhãn yếu). Tách danh sách họ làm hai nhóm:
   - Họ rõ ràng (Nguyễn, Trần, Lê, Phạm, Huỳnh, Phan, Võ, Vũ, Đặng, Bùi, Đỗ, Hồ, Ngô, Đinh, Đoàn, Trịnh...): giữ luật vòng 2.
   - Họ trùng từ thường (Cao, Đồng, Dương, Lâm, Lưu, Lý, Quản, Từ, Thông, Tiêu, Thái, Thân, Mai, Giang, Hồng, Hoàng, Hà, La, Yên, Chu, Châu, Kim, Ngân, Phương, Quế, Trang, Đào, Tô, Tạ, Triệu, Đàm, Tăng, Trầm, Bạch, và mọi họ khác không chắc): chỉ ẩn khi có từ 3 từ **và** từ thứ hai là tên đệm có dấu trong danh sách: Văn, Thị, Đức, Ngọc, Minh, Hữu, Đình, Quang, Xuân, Thanh, Công, Bá, Gia, Bảo, Anh, Tuấn. Cụm 2 từ thì giữ nguyên (chấp nhận `BN CAO GIẢ` lọt).
   - Phải giữ nguyên, cả IN HOA và Hoa Chữ Đầu: `BN ĐỒNG Ý MỔ`, `BN DƯƠNG TÍNH`, `BN CAO NGUY CƠ NGÃ`, `BN QUẢN LÝ THA`, `BN LÂM SÀNG ỔN`, `BN HỒNG CẦU THẤP`, `BN LƯU VIỆN`, `BN LƯU Ý DỊ ỨNG`, `BN ĐỒNG TỬ GIÃN`, `BN GIANG MAI`, `BN THÔNG LIÊN THẤT`, `BN TIÊU HÓA KÉM`, `BN HOÀNG ĐẢN`, `BN CHU KỲ KINH`, `BN CAO CHOLESTEROL`, `BN CAO ĐƯỜNG HUYẾT`, `BN THÔNG BÁO MỔ`, `BN THÁI ĐỘ HỢP TÁC`, `BN MAI NHẬP VIỆN`, `BN TỪ HÀ NỘI`, `BN THÂN MÌNH ĐAU`, `BN BẠCH CẦU TĂNG`.
2. **Từ thứ hai là "Văn" hoặc "Thị"** và sau đó còn từ viết hoa: luôn là tên, với mọi nhãn, bỏ qua kiểm tra lâm sàng ở từ đầu và ở từ ngay sau "Văn"/"Thị". Phải ẩn hết: `Họ tên Triệu Văn Giả`, `HỌ TÊN TRIỆU VĂN GIẢ`, `Người bệnh Đàm Thị Giả`, `Họ tên Tăng Văn Giả`, `Họ tên Trầm Thị Giả`, `Người bệnh Lò Văn Giả`, `Họ tên Nguyễn Thị Tuyến`, `Họ tên Nguyễn Văn Thừa`. Vẫn giữ: `BN TĂNG HUYẾT ÁP`, `BN TRIỆU CHỨNG GIẢM`, `BN ĐÀM NHIỀU`. Thêm họ Tăng, Trầm, Văn, Lò, Bạch, Diệp.
3. **Mã ca**: sau nhãn là `CA-` hoặc `HS-` kèm số thì không ẩn. `Họ tên BN CA-002 đau đầu`, `Họ tên CA-001` giữ nguyên.
4. **Không ăn chữ sau tên**: `NGƯỜI BỆNH NGUYỄN VĂN GIẢ CAO HUYẾT ÁP` ra `NGƯỜI BỆNH [đã ẩn] CAO HUYẾT ÁP`. Khi dừng trước từ lâm sàng mà từ ngay trước là "cao" thì trả "cao" lại.
5. **Nhãn mạnh, chỉ 1 từ viết hoa và ngay sau là từ viết thường**: không ẩn. `Tên bệnh nhân Dị ứng penicillin`, `Họ tên Bí mật`, `Họ tên – Năm sinh` giữ nguyên. Thêm "dị", "nhập", "khai", "năm", "địa", "mã" vào danh sách từ không phải tên; `TÊN BỆNH NHÂN DỊ ỨNG PENICILLIN` giữ nguyên.
6. **Dấu ngăn**: nhận thêm dấu chấm, phẩy, gạch chéo ngay sau nhãn, và khoảng trắng U+2009. `BN. Nguyễn Văn Giả`, `B/N Nguyễn Văn Giả`, `Họ tên, Nguyễn Văn Giả`, `Họ tên.... Nguyễn Văn Giả`, `BN nữ, Nguyễn Thị Giả` ẩn hết tên. Với nhãn yếu, dấu chấm và phẩy chỉ nhận khi họ thuộc nhóm rõ ràng hoặc từ thứ hai là "Văn"/"Thị", để không ẩn đầu câu sau.

Không đổi thứ tự gọi với `maskResidualPii`. Lỗi của luật cũ trong `pii-guard-patterns.js` để việc khác.
Test: thêm từng câu trên vào tệp mới `test/t126f-che-ten-vong-3.test.js`, có xuất Word qua `exportApprovedCaseDocx` cho ít nhất 6 câu phải giữ và 6 câu phải ẩn. Các quy định khác và mục "Xong khi" như trên.

## Vòng 4 (vòng hẹp, người dùng đã duyệt thêm)

Mã vòng 3 nằm chưa commit trong thư mục làm việc. Chỉ sửa `lib/word-export/name-guard.js`, `lib/word-export/name-guard-words.js` và thêm một tệp test. Mọi câu ở vòng 1 đến 3 phải giữ kết quả. So **có dấu**.

1. **Ẩn nhầm "thị lực"**. `hasVanThi` trong `findNameEnd` chỉ đúng khi từ đầu thuộc `CLEAR_SURNAMES` hoặc `AMBIGUOUS_SURNAMES`. Thêm họ "chử" và các họ Việt hiếm còn thiếu mà chắc chắn là họ (ví dụ "âu", "bành", "đới", "nhan", "ngưu", "tiết", "sầm", "lô", "lù", "giàng", "vàng", "sùng", "thào", "quàng", "cầm", "hoàng") vào nhóm trùng từ thường. Không thêm họ nếu nó làm hỏng câu phải giữ.
   - Giữ nguyên, cả IN HOA và Hoa Chữ Đầu: `BN GIẢM THỊ LỰC`, `BN CẬN THỊ NẶNG`, `BN MẤT THỊ LỰC`, `BN VIỄN THỊ HAI MẮT`, `BN LOẠN THỊ NHẸ`, `BN RỐI LOẠN THỊ GIÁC`, `Họ tên Mất Thị Lực`.
   - Ẩn hết: `BN Chử Văn Giả`, `BN Giàng Thị Giả`, `HỌ TÊN SÙNG VĂN GIẢ`.
2. **Họ trùng từ thường còn sót**. Chuyển `nghiêm`, `khương`, `tống`, `vương`, `khổng`, `phùng` từ nhóm rõ ràng sang nhóm trùng từ thường. Thêm danh sách cặp hai từ đầu không phải tên, dùng cho cả hai loại nhãn khi không có `hasVanThi`: "hồ sơ", "phạm vi", "huỳnh quang", "phan tả", "đinh lăng", "đinh râu", "đinh nhọt".
   - Giữ nguyên: `BN NGHIÊM TRỌNG`, `BN HỒ SƠ ĐẦY ĐỦ`, `BN PHẠM VI ĐAU RỘNG`, `Tên Đinh Lăng`, `BN ĐINH RÂU MÔI TRÊN`, `BN ĐINH NHỌT`, `BN HUỲNH QUANG DƯƠNG TÍNH`.
   - Ẩn hết: `BN Phùng Văn Giả`, `BN Vương Thị Giả`, `BN Phạm Văn Giả`, `BN Hồ Ngọc Giả`.
3. **Tên đệm và dấu chấm**.
   - Thêm tên đệm: thu, kim, mỹ, bích, hoài, thùy, thúy, diệu, hồng, lan, phương. Chuyển "trương" sang nhóm rõ ràng. Ẩn hết: `BN Hoàng Thu Giả`, `BN Cao Mỹ Giả`, `BN Trương Giả`. Giữ nguyên: `BN HỒNG CẦU THẤP`, `BN HOÀNG ĐẢN`, `BN TỪ PHƯƠNG XA`.
   - Nhãn mạnh mà sau nhãn có đúng một dấu chấm hoặc phẩy: chỉ ẩn khi từ đầu là họ (một trong hai nhóm). `Đã hỏi họ tên. Panadol Extra 2 viên` giữ nguyên; `Họ tên, Nguyễn Văn Giả` và `Họ tên.... Nguyễn Văn Giả` vẫn ẩn.
   - Từ đầu là "từ": chỉ ẩn khi từ thứ hai là "Văn"/"Thị" và còn từ sau. `BN TỪ THANH HÓA`, `BN TỪ QUANG NAM` giữ nguyên; `BN Từ Văn Giả` ẩn.

Chấp nhận, không sửa: `BN CAO GIẢ`, tên nước ngoài sau nhãn yếu, tên một từ sau nhãn mạnh khi sau đó là chữ thường, lỗi của luật cũ trong `pii-guard-patterns.js`.

Test: tệp mới `test/t126g-che-ten-vong-4.test.js`, mỗi câu trên một ca, và ít nhất 3 câu giữ, 3 câu ẩn qua `exportApprovedCaseDocx`. `name-guard.js` đang 199 dòng: cần thì gộp hoặc chuyển hằng số sang `name-guard-words.js`. Mỗi tệp dưới 200 dòng. Các quy định khác và mục "Xong khi" như trên.

Ghi chú: một lượt agy trước đã viết dở vòng 4 trong `name-guard.js` (đang 205 dòng, phải đưa về dưới 200), `name-guard-words.js` và `test/t126g-che-ten-vong-4.test.js` (ca số 4, xuất Word, đang đỏ). Làm tiếp trên đó: đối chiếu từng câu ở trên, bổ sung câu còn thiếu, không viết lại từ đầu.

## Vòng 5 (rất hẹp, người dùng đã duyệt thêm)

Mã vòng 4 đã commit. Chỉ sửa `lib/word-export/name-guard.js`, `lib/word-export/name-guard-words.js` và thêm một tệp test. Đúng ba điểm dưới, không làm gì thêm. Không sửa test cũ. So **có dấu**.

1. Thêm vào `NON_NAME_PAIRS`: "trương lực", "trương nở", "trương phình", "trương tĩnh", "đinh nội", "đinh nẹp", "đinh vít", "đinh ốc", "đinh kirschner", "phạm phòng", "phạm pháp", "phạm quy", "phạm lỗi", "phạm tội", "ngô thù", "ngô độc", "võ vàng", "lê lết", "bùi nhùi", "trần truồng", "huỳnh liên", "lưu kim", "lưu hồng", "cao kim", "đồng kim".
2. Trong `findNameEnd`, cặp từ này chỉ chặn việc ẩn khi nhãn yếu, hoặc khi nhãn mạnh mà có dưới 3 từ: `if ((!isStrong || rawTokens.length < 3) && NON_NAME_PAIRS.has(...)) return -1;`
3. `hasVanThi` không đúng khi từ thứ hai và thứ ba là "thị lực", "thị giác" hoặc "thị trường".

Giữ nguyên, cả IN HOA và Hoa Chữ Đầu: `BN TRƯƠNG LỰC CƠ GIẢM`, `Người bệnh Trương Lực Cơ Tăng`, `BN LƯU KIM LUỒN`, `BN ĐINH NỘI TỦY`, `BN TĂNG THỊ LỰC`, `BN LƯU HỒNG CẦU`, `BN CAO KIM LOẠI`, `Tên Đinh Lăng`.
Ẩn hết: `Họ tên Phạm Vi Giả`, `BN Trương Văn Giả`, `BN Trương Giả`, `BN Tăng Thị Giả`, `BN Lưu Văn Giả`.

Test: tệp mới `test/t126h-che-ten-vong-5.test.js`, mỗi câu một ca, và ít nhất 2 câu giữ, 2 câu ẩn qua `exportApprovedCaseDocx`. Mỗi tệp dưới 200 dòng. Các quy định khác và mục "Xong khi" như trên. Không commit, không push.
