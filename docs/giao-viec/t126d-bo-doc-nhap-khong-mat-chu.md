# T126d: bộ đọc nháp không được bỏ dòng có chữ thật

Lỗi có từ trước T126, ghi ở mục "Còn lại sau vòng 3" của T126 trong `docs/nhat-ky.md`, cộng thêm lỗi tester và reviewer thấy khi làm T131. Bộ đọc nháp dùng chung cho màn hình, form cũ và form mới, nên sửa hẹp, không viết lại.

Tệp được sửa: `lib/word-export/viet-y-draft-parser.js`, `viet-y-draft-parser-helpers.js`, `viet-y-placeholder.js`, hằng `PII_LABEL_RE` trong `viet-y-inline-fill.js`, và `badt-history.js` (chỉ lỗi 4). Quá 200 dòng thì tách tệp. Không đọc `node_modules`, không thêm thư viện.

## Lỗi

1. **Dòng bị coi là tiêu đề rồi bỏ.** `Huyết áp khó đo do tay run`, `Huyết áp 130/80 mmHg`, `pH nước tiểu đục, chưa đo được`, `Glucose đo lại vào buổi chiều`, `Tiền sử viêm dạ dày 2022`: mở đầu bằng từ khoá tiểu mục, không có `:` nên mất.
   Sửa: chỉ bỏ dòng khi nó TRỌN VẸN là tiêu đề: có ký hiệu `(a)`..`(g)`/`4a`.. hoặc trùng tiêu đề do `viet-y-draft-composer.js`, `viet-y-draft-sections.js`, khung nháp Claude sinh ra. Dòng mở đầu bằng từ khoá mà không có ký hiệu và không trùng tiêu đề thì vẫn chuyển mục như cũ nhưng GIỮ dòng. Có ký hiệu mà phần sau tên tiểu mục còn chữ hoặc số thật thì giữ.
2. **Cụm `[BS điền: <chữ thật>]`** ở `YBS kết luận:`, `Bảng Lục bộ: <chữ thật> [BS điền]`, `(1)–(10) …: [BS điền: <chữ thật>]` bị bỏ cả dòng. Sửa `SKIP_YBS_RE`, `SKIP_LINE_PATTERNS.sec5`, `.sec6`: chỉ bỏ khi ngoặc đúng trọn là cụm giữ chỗ do code sinh (dùng danh sách có sẵn ở `viet-y-placeholder.js`) và không có chữ thật bên ngoài.
3. **Ba vùng nhiệt gõ chung một dòng** (`Trán: 36,7; Lòng bàn tay: 36,2; Lòng bàn chân: 35,9`): mỗi vùng chỉ nhận số của mình. Không tách chắc chắn được thì để ô trống, dòng vẫn được in nguyên văn.
4. **Dòng có nhãn `[Nguồn: xét nghiệm]` khi ca KHÔNG có chỉ số đính kèm** đang mất. Sửa: bộ đọc trả thêm các dòng đó ở một trường riêng (ví dụ `sec3LabLines`), form mới in ra khi `rankedLabs` rỗng. Có chỉ số đính kèm thì vẫn bỏ như cũ.
5. **Tên người còn lọt:** `Họ tên Nguyễn Văn Giả` (không có `:`), `Người nhà: Lê Thị Giả`. Bỏ khi nằm ở Mục 1. Không được bỏ câu thường như `Người nhà kể bệnh nhân ngủ ít`, kể cả ở Mục 1.

## Không đổi

- Nháp do `composeVietYDraft` sinh ra phải cho kết quả đọc giống hệt trước khi sửa. Test: so `parseDraftForVietYTemplate` cũ và mới trên ít nhất 3 nháp mẫu (ghi cứng kết quả cũ hoặc hash).
- Khung sửa trên màn hình (`attachEditRegions`, `measure-rows`) không lệch dòng. Nếu một sửa đổi làm lệch thì dừng sửa chỗ đó và ghi vào báo cáo.

## Test

Test viết sẵn: `test/t126d-bo-doc-nhap.test.js`, KHÔNG sửa. Ba mã hash cuối tệp là kết quả đọc trước khi sửa của nháp do hệ thống sinh ra, phải giữ nguyên. Mỗi tệp dưới 200 dòng, comment tiếng Việt, chỉ dữ liệu giả CA-001.

`lib/auto-draft/word-safe-draft.js` có `TABLE_ONLY_KEYS` cho 4d, 4e: nếu sau khi sửa bộ đọc mà dòng chữ ở 4d, 4e vẫn mất thì được sửa tệp này, miễn không làm mất số đo.
Test cũ nào ghi nhận hành vi bỏ dòng thì được sửa theo luật mới, kể tên và lý do trong báo cáo. Không xoá test.

Xong khi `npm run lint`, `npm test` đạt hết. Không chạy `npm run build`, không sửa `docs/README.md`.
