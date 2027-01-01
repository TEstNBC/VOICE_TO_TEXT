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
