# Kế hoạch giai đoạn mới: AI hỏi bệnh, máy đo, từ y khoa

Ngày 1/1/2027, bản 3, người dùng đã duyệt ngày 1/1/2027. Mốc demo: 14/1/2027. Viết sau khi đọc code và tài liệu trong repo.
Thay cho file `KE-HOACH.md` gửi trước đó. Luật chung vẫn là `AGENTS.md` của repo, trừ hai chỗ ở mục "Sửa luật" bên dưới.

## Phạm vi

- Web điền mục 1 đến mục 6 của bản nháp, in ra form mới `assets/templates/viet-y-badt-chuan.docx`.
- Bác sĩ tự điền: mọi dòng "YBS kết luận", mục 5 (mạch lý), mục 6 (định hướng điều trị). Từ mục 7 web không điền.
- Phiếu đồng ý: bỏ qua trong bản demo, chờ phòng khám duyệt.
- Chỉ dùng dữ liệu giả.
- Làm tiếp trên code React + Next.js đang có trong repo. Không dựng dự án mới, không đổi công nghệ.

## Cập nhật 2/1/2027: phòng khám đổi form bệnh án

Phòng khám gửi form mới `Form_BADT_Viet_Y_CHUAN.docx` và skill `lap-benh-an-viet-y` v3. Form mới chia Phần I, rồi A. Y học hiện đại, B. Y học cổ truyền, C. Điều trị; không còn mục 1/ đến 12/.

- Chỗ nào ghi vào đâu: `docs/02-ky-thuat/anh-xa-form-badt.md`. Bảng "Dữ liệu vào đâu trong bệnh án" bên dưới nay là mục của **bản nháp trong web**, không phải mục của file Word.
- Bản nháp trong web giữ mục 1/ đến 6/, vì bộ lọc an toàn, connector và khối số đo đang dựa vào đó.
- Bác sĩ vẫn tự điền: mọi chẩn đoán, khám bộ phận, biện chứng, toàn bộ phần C, tiên lượng, chữ ký.

| Thứ tự | Việc | Trạng thái |
| --- | --- | --- |
| 1 | T131: file Word tải về dùng form mới, kèm skill | PR riêng, xem nhật ký |
| 2 | T132: tờ Word trên màn hình dùng form mới, gỡ form cũ | Xong trên máy (T132, T132d), chờ duyệt để push |
| 3 | T133: thêm ô nháp cho vọng, văn, vấn, xúc chẩn và khám bộ phận (web, connector, skill) | Viết brief sau T132 |
| 4 | T134: đơn thuốc 1 trang từ toa bác sĩ đã kê | Chờ form `Form_DonThuoc_Viet_Y.docx` và pháp lý |

Làm T131, T132 trước T129 (máy PI) và Việc 3, để không phải nối dữ liệu vào form cũ rồi sửa lại. Bốn câu cần phòng khám trả lời nằm cuối tài liệu ánh xạ.

## Thứ tự một ca khám

1. Phiếu đồng ý (bỏ qua trong demo). 2. AI hỏi trước khi khám. 3. Máy đo. 4. Mic và camera. 5. Gộp bản nháp. 6. Bác sĩ kiểm tra, điền kết luận, duyệt. 7. Xuất Word.

Bước 2, 3, 4 mở được theo thứ tự bất kỳ. Bản để xem và duyệt: `quy-trinh-tro-ly-bac-si.html`.

## Đã có, không làm lại

| Phần | Ở đâu |
| --- | --- |
| Ghi âm Soniox, tách người nói | `lib/soniox/`, `hooks/use-soniox-recorder.js` |
| Đọc chữ viết tay, phiếu xét nghiệm | `app/api/doc-chu`, `app/api/doc-phieu-xn` |
| Gộp bản nháp có ghi nguồn, lọc thuốc và chẩn đoán | `lib/merge/`, `lib/claude-draft/` |
| Xuất Word từ file mẫu của phòng khám | `lib/word-export/` |
| Trang hỏi bệnh bước P1, 8 câu giả | `app/hoi-benh/` (nhánh `main`, T124) |

## Dữ liệu vào đâu trong bệnh án

| Mục trong Word | Lấy từ | Hiện trạng |
| --- | --- | --- |
| 1. Giới tính, tuổi, cân nặng, chiều cao | Hồ sơ ca, ghi chú, AI hỏi | Đã điền. Chưa nhận từ AI hỏi |
| 1. Tên, ngày sinh, địa chỉ, điện thoại, email | Phần thông tin cá nhân trên trang Hỏi bệnh, gõ tay | Chưa điền. Code đang ghi "[Ẩn danh...]" vào ô tên |
| 1. Nghề nghiệp, con cái | AI hỏi (con cái: HC6, HC7) | Chưa điền |
| 2a. Nguyên nhân đến khám | Ghi âm và AI hỏi (LD1–LD5), gộp chung | Đang nằm trong khung nháp. Chưa nhận từ AI hỏi |
| 2b. Đề nghị của bệnh nhân | Ghi âm, AI hỏi | Đã có khung. Chưa nhận từ AI hỏi |
| 2c. Bảng stick, mục (1) đến (56) | AI hỏi, số mục nằm ở cuối mỗi câu | Đã có khung. Chưa nhận từ AI hỏi |
| 3. Xét nghiệm | Phiếu xét nghiệm | Đã có |
| 4a. Áp huyết hai tay, nhịp tim, SpO2 | Máy đo huyết áp, máy CMS70A (SpO2) | Có khung, số lấy từ ghi chú. Chưa nối máy |
| 4b, 4c. pH, glucose | Ghi chú của y sĩ | Đã có |
| 4d. Nhiệt: trán, lòng bàn tay, lòng bàn chân | Bác sĩ đọc qua mic, hoặc nhập tay | Ô Word đã đúng. Chưa đọc được nhiệt độ từ lời nói |
| 4e. PI 8 vị trí: PI(T), PI(P), PR(T), PR(P), Sóng | Máy đo PI | Đã điền đúng ô, số lấy từ ghi chú. Chưa nối máy |
| 4f. Covid, 4g. Tiền sử | AI hỏi (SL12, NB1–NB8), ghi chú | 4f để bác sĩ điền. 4g chưa nhận từ AI hỏi |
| 5, 6 | Bác sĩ | Giữ nguyên |

## Sửa luật, người dùng đã đồng ý ngày 1/1/2027

Lý do: phòng khám cần thông tin bệnh nhân để lập hồ sơ bệnh án, chỉ lưu hành nội bộ. Việc nào cần thì sửa `AGENTS.md` ngay trong nhánh của việc đó, ghi đúng hai ý sau:

1. Được nhập họ tên, ngày sinh, địa chỉ, điện thoại, email để điền bệnh án. Không gửi cho Soniox, AI hay dịch vụ ngoài; không log; không đưa vào bản nháp (Việc 3).
2. Thêm loại `hoi_benh` vào kho tạm 72 giờ đã mã hoá (Việc 4).

Vẫn giữ: chỉ dùng thông tin giả cho tới khi có phiếu đồng ý và pháp lý duyệt. Lưu nội bộ vẫn là xử lý dữ liệu sức khỏe.

## Thứ tự giao Antigravity, chốt ngày 1/1/2027

Người dùng để bộ câu hỏi (Việc 3, 4) lại làm sau. Làm trước các việc không phụ thuộc nó:

| Thứ tự | Brief | Thuộc việc |
| --- | --- | --- |
| 1 | T126 Word chữ thật, đúng form (đã xong, chờ PR) | 2 |
| 2 | T127 Khối "Số đo" nhập tay, nền cho các máy đo | 6, 7, 8 |
| 3 | T128 Từ y khoa cho ghi âm (đã xong, chờ PR; chưa đo trước/sau) | 5 |
| 4 | T129 Máy PI CMS70A, sau khi thử máy thật | 7 |
| 5 | Viết sau: số đo nghe từ mic, máy huyết áp | 6, 8 |

## Các việc, mỗi việc một nhánh và một PR

### Việc 1: So bệnh án đã khám với file mẫu (người dùng và Claude làm, không giao Antigravity)

- Người dùng gửi một bệnh án đã khám, **đã che** tên, ngày sinh, địa chỉ, điện thoại, email, mã hồ sơ, ảnh và chữ ký. Không đưa file này vào repo.
- Ghi lại từng mục: cách viết, đơn vị, số chữ số thập phân, mục nào hay bỏ trống, chỗ khác mẫu.

Xong khi: có bảng "ô nào, viết thế nào" để làm Việc 2.

### Việc 2: Xuất Word bằng chữ thật, đúng chỗ trong form

- Brief chi tiết: `docs/giao-viec/t126-word-chu-that-dung-form.md`.
- Bỏ các khung nháp màu (`BOX_ANCHORS`) ở file Word tải về. Trên màn hình vẫn giữ khung, vì đó là chỗ bác sĩ bấm vào để sửa.
- 2a, 2b: viết tiếp ngay sau tiêu đề. 2c: các dòng ngay dưới tiêu đề.
- 4a, 4b, 4c: thay vào đúng chỗ trống in sẵn như `T……/ P……`, `=???`, `. . . .mmol/l`. Không có số thì giữ nguyên chỗ trống của mẫu.
- "YBS kết luận" và các lựa chọn in sẵn giữ nguyên để bác sĩ điền.
- Chữ điền vào theo font và cỡ chữ của mẫu. Nhãn `[Nguồn: ...]` chỉ hiện trên màn hình duyệt, không in ra Word.
- Chỉ xuất bản này sau khi bác sĩ đã duyệt.

Xong khi: xuất một ca giả, mở bằng Word, từng giá trị nằm đúng chỗ theo bảng của Việc 1, không còn khung nháp, bố cục mẫu không vỡ.

### Việc 3: Bộ câu hỏi phòng khám và thông tin cá nhân

- Trước khi bắt đầu: cập nhật `main`, hoàn tất nhánh `t125-test-quyet-dinh-hoi-benh` đang dở.
- Thay 8 câu giả trong `lib/hoi-benh/question-bank.js` bằng bộ câu hỏi tầm soát của phòng khám: 40 câu chính (MĐ 4, AT 2, HC 8, LD 5, NB 8, SL 13), rồi các nhóm A–L. Không tự thêm hoặc sửa câu hỏi y khoa.
- Mỗi câu kèm số mục bảng stick. Chia nhiều tệp để mỗi tệp dưới 200 dòng.
- Thông tin cá nhân (họ tên, năm sinh, địa chỉ, điện thoại, người thân: một phần MĐ3, HC1–HC4) là một màn **gõ tay**, tắt mic ở màn này. Lý do: tên riêng và số điện thoại dễ nghe sai, và không được gửi ra dịch vụ ngoài.
- Trong demo thông tin này chỉ giữ trong bộ nhớ trang tới khi xuất Word.
- Thêm điều kiện theo tuổi và giới tính. Hiện `showIf` chỉ xét đáp án của câu trước.
- Thêm "Không rõ", khác với "Bỏ qua".
- AT1, AT2 trả lời "Có": dừng hỏi, hiện ngay màn hình gọi nhân viên, không chờ AI.
- Câu B4 (ý nghĩ tự hại) chỉ bật khi phòng khám đã duyệt câu hỏi và cách nhân viên xử lý.

Xong khi: thử 3 ca giả (nam, nữ, dưới 18 tuổi) hiện đúng câu; AT1 "Có" thì màn hình gọi nhân viên hiện ngay; tên giả vào đúng ô Word và không có trong bất kỳ yêu cầu nào gửi tới Soniox hay AI.

### Việc 4: Gộp AI hỏi với hội thoại bác sĩ thành một dữ liệu chung

- Câu trả lời từ trang Hỏi bệnh lưu kho tạm loại `hoi_benh` (cần duyệt luật số 2), rồi vào bản nháp như một nguồn mới bên cạnh ghi âm, chữ viết tay, xét nghiệm.
- Màn hình bác sĩ hiện câu trả lời của AI hỏi cạnh phần ghi âm, kèm danh sách câu chưa trả lời để bác sĩ hỏi thêm.
- Luật gộp:
  - Hai nguồn nói giống nhau: một dòng, ghi cả hai nguồn.
  - Nói khác nhau: hiện cả hai, bác sĩ chọn.
  - Chỉ một nguồn có: giữ, ghi nguồn đó.
  - Không nguồn nào có: để trống, không đoán.

Xong khi: một ca giả có đủ 4 trường hợp trên cho ra đúng kết quả.

### Việc 5: Vốn từ y khoa

- `buildSonioxStartConfig()` trong `lib/soniox/constants.js` chưa gửi từ vựng. Thêm `context.terms`, dùng cho cả ghi âm khi khám và trang Hỏi bệnh.
- Từ điển để ở tệp riêng, phòng khám duyệt. Nguồn: bệnh án mẫu, bảng stick, tài liệu phòng khám đã bỏ thông tin bệnh nhân.
- Đây là gợi ý cho mỗi phiên, không phải huấn luyện model. Ưu tiên từ hay sai, không đưa cả tài liệu dài.
- Từ bác sĩ hay phải sửa thì người phụ trách thêm vào từ điển.
- Cấu hình chưa bật dịch hai chiều. Nếu demo cần dịch Việt–Anh thì tách thành một việc riêng.

Xong khi: đọc cùng một đoạn mẫu trước và sau, ghi lại số từ y khoa sai của mỗi lần.

### Việc 6: Lấy nhiệt độ và huyết áp từ lời bác sĩ nói

- Kiểm ngày 1/1/2027: cho 6 câu nói mẫu qua `extractVietYClinicalData`, chỉ bắt được nhịp tim, không bắt được nhiệt độ và huyết áp.
- Nhận các cách nói: "trán 36,5", "lòng bàn tay 36 độ 2", "ba mươi sáu độ rưỡi", "huyết áp tay trái 128 trên 82".
- Chỉ nhận số khi câu có nói rõ vị trí đo. Nói lại thì lấy số sau và báo đã đổi.
- Số nghe được chỉ là đề xuất: hiện ở ô nhiệt độ, bác sĩ bấm xác nhận mới vào bệnh án. Luôn sửa tay được.
- Ghi âm chạy cùng lúc với đo PI hoặc huyết áp. Cùng một chỉ số thì số từ máy đứng trước số nghe được; lệch nhau thì báo.

Xong khi: bộ câu mẫu (gồm câu nói số tuổi, số ngày, liều thuốc) ra đúng số đo, không bắt nhầm số khác.

### Việc 7: Máy đo PI Contec CMS70A (USB, cổng COM)

- Code Python `doc_cms70a.py` đã đọc được SpO2, PR, PI và sóng. Bộ giải mã đã chuyển sang JavaScript trong trang thử `thu-may-pi-cms70a.html`.
- Bước 7a: mở trang thử bằng Chrome hoặc Edge với máy thật. So PI trên web với màn hình máy; lệch 10 lần thì sửa `PI_CHIA`.
- Bước 7b: đưa PHẦN 1 và PHẦN 2 của trang thử vào `lib/` và `hooks/` của dự án, mỗi tệp dưới 200 dòng, kèm test.
- Chọn vị trí đo trước khi bấm: 4 ngón tay, 4 ngón chân, bên Trái và Phải.
- Mỗi lần đo 60 giây, ra 4 số cho từng chỉ số: cuối cùng, trung bình, thấp nhất, cao nhất; kèm đường sóng.
- PI và PR vào đúng ô của bảng 4(e), SpO2 vào 4(a).
- Cột "Sóng không đều / biên độ": bác sĩ xem hình rồi điền. Web không tự kết luận.
- Đủ 16 vị trí, mỗi vị trí 60 giây là 16 phút nếu dùng 1 máy. Code Python đọc được nhiều máy cùng lúc; có nhiều máy thì web làm tương tự. Cho phép bỏ trống vị trí chưa đo.
- Rút máy giữa chừng thì bỏ lần đo, báo đo lại.

Xong khi: đo cùng một ngón, số trên web khớp màn hình máy; kết quả vào đúng dòng và cột trong Word.

### Việc 8: Máy đo huyết áp Microlife BP3GY1-2N (Bluetooth)

- Máy dùng BLE, dịch vụ riêng `0xFFF0` (nhận `0xFFF1`, gửi `0xFFF2`), không phải dịch vụ huyết áp chuẩn. Nối được bằng Web Bluetooth.
- Cách đọc đã chuyển từ `bpm_bt.py` (giấy phép MIT, giữ dòng ghi công) sang JavaScript trong trang thử `thu-may-huyet-ap-bp3gy1.html`.
- Chưa thấy lệnh nào bắt máy bắt đầu đo từ xa. Người đo bấm START trên máy; đo xong giữ START 8 giây để bật Bluetooth, rồi bấm "Lấy số tay Trái" hoặc "Lấy số tay Phải" trên web.
- Bộ nhớ máy giữ số của người đo trước. Chỉ nhận lần mới nhất, đo trong 10 phút vừa rồi; không dùng một lần đo cho cả hai tay.
- Mỗi lần kết nối thì chỉnh giờ máy theo máy tính. Không ghi tên bệnh nhân vào máy.
- Không dùng `bpm_db.py`, vì nó lưu số đo không mã hoá vào SQLite trên máy tính.
- Bước 8a, làm được ngay: bấm "Kiểm tra kết nối" trên trang thử với máy thật.
- Bước 8b, khi đã thay bóng hơi: đo thật và so số.
- Luôn có ô nhập tay cho hai tay. Bản demo dùng ô này nếu máy chưa sửa kịp.

Xong khi: 10 lần đo liên tiếp, số trên web trùng số trên máy.

### Việc 9 (làm cuối): lưu hồ sơ bệnh án nội bộ

- Lưu thông tin cá nhân và bệnh án vào PostgreSQL trên máy chủ của mình, để sau này mở web xem lại hồ sơ của bệnh nhân.
- Dựng và thử bằng dữ liệu giả trước. Mở cho bệnh nhân thật khi có phiếu đồng ý và pháp lý duyệt.
- Bắt buộc có: đăng nhập, bác sĩ chỉ xem ca của mình, mã hoá thông tin cá nhân, nhật ký ai xem hồ sơ nào, thời hạn lưu và xoá, sao lưu mã hoá.

## Cách nối máy đo

1. Ưu tiên nối thẳng từ trình duyệt: PI dùng Web Serial, huyết áp dùng Web Bluetooth. Chrome hoặc Edge trên máy tính, chạy HTTPS hoặc `localhost`.
2. Dự phòng: code Python chạy nền trên máy phòng khám, gửi số cho web qua `localhost`, chỉ nhận kết nối từ địa chỉ web của dự án.

Web Bluetooth chỉ hỗ trợ BLE. Một cổng COM chỉ mở được ở một nơi, nên tắt code Python trước khi thử trên web. Luôn giữ ô nhập tay.

## Còn chờ

| Cần gì | Việc |
| --- | --- |
| Bệnh án đã khám, đã che thông tin bệnh nhân | 1, 2 |
| Bản sao trang hỏi bệnh: mới đọc được 40 câu chính, nhóm A và một phần nhóm B | 3 |
| Phòng khám duyệt cách xử lý dấu hiệu nguy hiểm | 3 |
| Phiếu đồng ý, người duyệt pháp lý | Dùng bệnh nhân thật, 9 |
| Tài liệu, danh sách từ y khoa của phòng khám | 5 |
| Ô PI trong bệnh án ghi số cuối cùng, trung bình, thấp nhất hay cao nhất | 7 |
| Phòng khám có mấy máy CMS70A, có đo đủ 16 vị trí không | 7 |
| Thay bóng hơi máy huyết áp bằng loại đúng của hãng | 8b |
