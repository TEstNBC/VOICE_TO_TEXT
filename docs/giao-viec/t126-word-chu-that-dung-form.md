# T126: file Word tải về là chữ thật, nằm đúng chỗ trong form

Người dùng duyệt ngày 1/1/2027. Đây là Việc 2 của `docs/03-san-pham/ke-hoach-giai-doan-moi.md` (đọc trước).

## Vấn đề
File Word tải về chèn khung xanh "BẢN NHÁP · MỤC ..." dưới từng mục, còn chỗ trống in sẵn của mẫu (`T……/ P……`, `=???`) thì bỏ không. Phòng khám muốn chữ nằm ngay trong form như bệnh án điền tay.

## Điều phải biết trước khi sửa
`fillVietYTemplateXml` dùng chung cho hai nơi:
- File tải về: `lib/word-export/docx-builder.js`.
- Tờ Word trên màn hình: `components/doctor/word-paper-model.js`. Ở đây khung nháp là **chỗ bác sĩ bấm vào để sửa** (`lib/word-preview/edit-regions.js`). Bỏ khung là mất chức năng sửa.

Vì vậy: thêm chế độ, không thay cách cũ.

## Thiết kế đã chốt
- `fillVietYTemplateXml(templateXml, data, { mode = "draft" } = {})`. Mặc định `"draft"`: kết quả giống hệt hiện nay, từng ký tự.
- `docx-builder.js` gọi với `mode: "final"`.
- Phần điền mới để ở tệp mới `lib/word-export/viet-y-inline-fill.js`.

### Chế độ `"final"`

| Mục | Neo `paraId` | Cách điền |
| --- | --- | --- |
| 1 | các ô bảng 1 | Điền ô như hiện nay, không chèn khung mục 1. Ô tên giữ cách ghi mã ca như hiện nay (Việc 3 mới đổi) |
| 2a | `3CEAE458` | Một ý thì viết tiếp ngay sau dấu hai chấm. Nhiều ý thì mỗi ý một đoạn ngay dưới |
| 2b | `1A46CA2E` | Viết tiếp sau tiêu đề |
| 2c | `28C701C2` | Mỗi dòng một đoạn ngay dưới |
| 3 | `74EA97E4` | Ghi chú là đoạn chữ thường. Bảng xét nghiệm giữ như hiện nay |
| 4a | `0BEB4B30` | Huyết áp hai tay vào `T……/ P……/`, nhịp tim hai tay vào `T…../ P…...`, SpO2 thay `???` |
| 4b | `5CB035E5` | Thay `???` thứ nhất bằng pH nước tiểu, thứ hai bằng pH nước bọt |
| 4c | `6F107AA4` | Số mmol/l vào chỗ trống mmol/l, số mg/dl vào chỗ trống mg/dl. Không tự đổi đơn vị |
| 4d, 4e | các ô bảng | Như hiện nay. Tham chiếu nhiệt là đoạn chữ thường |
| 4f, 4g | `55F5A587` | Mỗi dòng một đoạn ngay dưới |
| 5 | bảng Lục bộ | Mạch bác sĩ ghi thì điền như hiện nay, không chèn khung |
| 6 | `3A0B5B57` | Dòng (0) là đoạn chữ thường ngay dưới, chỉ khi bác sĩ có ghi |

### Quy tắc an toàn
1. **Không mất chữ.** Giá trị không khớp chỗ trống nào (ví dụ huyết áp không ghi tay nào) thì in nguyên câu thành đoạn ngay dưới mục đó. Không tự đoán tay Trái hay Phải.
2. Mẫu thiếu chỗ trống cần tìm thì cũng làm như điều 1, không báo lỗi, không làm hỏng file.
3. Chưa có số thì giữ nguyên chỗ trống in sẵn. Không in `[trống]`, `[BS điền]`, `[chưa có trong nguồn]`, `[chờ ghi âm]`.
4. Ngoại lệ của điều 3: chữ **mẫu** dễ bị hiểu là kết quả thật thì để trống ô, không giữ chữ mẫu. Gồm 8 ô mạch (`Phù sác`, `Phù đoản`...) và ô chiều cao `1m`.
5. Chỗ chưa chắc `[không rõ]`, `[35,9?]` giữ nguyên và tô vàng. Không được tự bỏ dấu hỏi.
6. "YBS kết luận" và các lựa chọn in sẵn giữ nguyên.
7. Bỏ nhãn `[Nguồn: ...]` và dấu gạch đầu dòng ở chữ in ra.
8. Chữ điền vào: Times New Roman, cùng cỡ với đoạn mẫu, màu đen.
9. Giữ dòng cảnh báo trên mục 7, trang xác nhận của bác sĩ, Phụ lục A và B.
10. Số ngoài chuẩn ở bảng nhiệt và PI vẫn tô nền như hiện nay.

## Được sửa
- Mới: `lib/word-export/viet-y-inline-fill.js`, `test/t126-word-chu-that.test.js`.
- Sửa: `lib/word-export/viet-y-template-fill.js`, `viet-y-tables-fill.js`, `ooxml-edit.js`, `docx-builder.js`.
- Test cũ kiểm khung nháp trong **file tải về**: sửa cho khớp chế độ `"final"`. Test của tờ trên màn hình không được sửa.
- `docs/README.md`: các dòng mục lục cho tài liệu giai đoạn mới đã có sẵn, không sửa.
- `docs/03-san-pham/ke-hoach-giai-doan-moi.md`: chỉ sửa đúng dòng T126 trong bảng "Thứ tự giao Antigravity", thêm " (đã xong, chờ PR)" sau "T126 Word chữ thật, đúng form". Không sửa chỗ nào khác của tệp này.
- `docs/nhat-ky.md`: thêm mục T126.

Không đụng `components/`, `lib/word-preview/`, `lib/merge/`, file mẫu `.docx`. Không thêm thư viện. Mỗi tệp code dưới 200 dòng, comment tiếng Việt ở chỗ quan trọng.

## Test bắt buộc (dữ liệu giả)
1. Chế độ mặc định: XML giống hệt trước khi sửa với cùng đầu vào.
2. Chế độ `"final"`: không còn chữ `BẢN NHÁP ·` và `[Nguồn:`.
3. Huyết áp Trái 128/82, Phải 131/84, nhịp tim 72 và 74, SpO2 97: mỗi số đúng chỗ, Trái và Phải không đổi chỗ cho nhau.
4. Chỉ có huyết áp chung 120/80: `T……/ P……` còn nguyên, câu huyết áp nằm ở đoạn dưới.
5. Glucose chỉ có mg/dl: chỗ mmol/l còn trống.
6. Ca trống hoàn toàn: không có ngoặc vuông nào do code thêm vào, 8 ô mạch và ô chiều cao trống.
7. `[35,9?]` còn nguyên và được tô vàng.
8. Chữ có `<`, `&`, `"` không làm hỏng XML; file `.docx` giải nén lại được và XML đọc được.
9. Chữ in sẵn từ mục 7 tới mục 12 giống hệt mẫu.

## Xong khi
- `npm run lint`, `npm test`, `npm run build` đạt.
- Người dùng xuất một ca giả, mở bằng Word, thấy chữ đúng chỗ và bố cục mẫu không vỡ.

Không commit, không push. Không gọi `codex_delegate`. Không đọc `.env*` (trừ `.env.example`) và `node_modules`.
