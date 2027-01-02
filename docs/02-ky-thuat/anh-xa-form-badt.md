# Ánh xạ bản nháp web sang form BADT mới

Ngày 2/1/2027. Form mới: `assets/templates/viet-y-badt-chuan.docx` (bản sao nguyên vẹn `Form_BADT_Viet_Y_CHUAN.docx` của phòng khám, 9 trang, chưa có dữ liệu bệnh nhân). Thay cho form cũ "BỆNH ÁN VÀ HƯỚNG DẪN ĐIỀU TRỊ" (mục 1/ đến 12/).

Nguồn: form trống, skill `lap-benh-an-viet-y` v3, và cách trình bày của một bệnh án đã điền do người dùng gửi. Bệnh án đó có thông tin bệnh nhân thật nên **không** đưa vào repo và không trích ở đây.

## Khác nhau chính

| | Form cũ | Form mới |
| --- | --- | --- |
| Cấu trúc | Mục 1/ đến 12/ | Phần I (hành chính), Phần II: A. YHHĐ, B. YHCT, C. Điều trị |
| Nhiệt lưu, PI, mạch | Bảng | Dòng chữ |
| Số đo | Ghi một chỗ (mục 4) | Ghi hai chỗ: A.IV 4.1 và B.V.1 |
| Chẩn đoán | Không có ô riêng | I.III, A.VI, B.VII: chỉ bác sĩ điền |

## Bảng ánh xạ

Bản nháp bên trong web vẫn giữ mục 1/ đến 6/ (bộ lọc an toàn và connector đang dựa vào đó). Chỉ bước in ra Word đổi chỗ.

| Mục nháp | Vào form mới |
| --- | --- |
| 1 Mã ca | Dòng "Mã người bệnh" ở đầu trang |
| 1 Giới tính, tuổi, năm sinh, nghề nghiệp | I.1 đến I.4. Họ tên, địa chỉ, điện thoại để trống |
| 1 Ngày khám | II.1 Vào viện |
| 1 Cân nặng, chiều cao | A.IV 4.1 Thể trọng |
| 2a Nguyên nhân đến khám | Dòng lời bệnh nhân đầu tiên (bỏ lời bác sĩ, câu hỏi, lời chào/mời): A.I Lý do vào viện. Các dòng còn lại: A.II Bệnh sử |
| 2b Đề nghị của bệnh nhân | A.I, viết sau "BN đề nghị:" |
| 2c Bảng stick | A.II Bệnh sử |
| 3 Xét nghiệm | A.V.1. Chỉ số bất thường thêm ở B.V.2 |
| 4a Áp huyết, nhịp tim, SpO2 | A.IV 4.1 và B.V.1 (a) |
| 4b pH | B.V.1 (b) |
| 4c Glucose | A.IV 4.1 và B.V.1 (c) |
| 4d Nhiệt lưu | A.IV 4.1 và B.V.1 (d) |
| 4e PI | A.IV 4.1 |
| 4f, 4g dòng "Ưu tiên cắt nguy cơ" | B.V.4 |
| 4f, 4g các dòng khác | A.III Mô tả và B.V.3 |
| 5 Mạch lý | B.IV.2 Mạch chẩn |
| 6 Định hướng điều trị | B.VI Biện chứng |
| Bác sĩ tự điền | I.III, I.IV, A.IV 4.2, A.V.3, A.VI, B.I đến B.IV.1, B.VII, toàn bộ C, chữ ký |

## Chữ in sẵn trong form có thể thành thông tin sai

Form in sẵn vài câu như thể đã khám. Nếu để nguyên khi chưa có dữ liệu thì bệnh án sai.

| Chữ in sẵn | Cách web xử lý |
| --- | --- |
| `SpO2 =98 (>95)` ở B.V.1 (a) | Bỏ số 98. Chỉ ghi số đo thật, không có thì `……` |
| `Nhiệt Lưu không chuẩn` ở B.V.1 (d) | Đổi thành `Nhiệt Lưu chuẩn / không chuẩn` để bác sĩ chọn |
| `BN nam, xx tuổi` ở B.VI | Thay bằng giới và tuổi của ca |
| `ăn uống được, tiêu tiểu thông` ở B.VI | Giữ chữ, tô vàng để bác sĩ xác nhận |
| `Bệnh nhân tỉnh, tiếp xúc tốt` ở 4.1 | Giữ chữ, tô vàng để bác sĩ xác nhận |
| `Việt Y test khi đói` ở B.V.1 (c) | Chỉ giữ "khi đói" khi nguồn ghi lúc đói |

## Cần phòng khám trả lời

1. Chuẩn nhiệt lưu: form cũ ghi trán 36,5–36,9, lòng bàn tay 36,0–36,4, lòng bàn chân 35,7–36,0 °C. Bệnh án mẫu ghi 36,7, 36,2 và từ 35,7 °C. Dùng bộ nào? Trước khi có trả lời, web chỉ in số đo, không in chuẩn.
2. Bảng chuẩn huyết áp, nhịp tim theo giới và nhóm tuổi (form mới cần "chuẩn", "vùng AH thấp", "vùng AH cao"). Repo chưa có bảng này nên web không tự ghi.
3. Skill v3 cho ghi "Chưa ghi nhận bất thường" ở mục không có thông tin. Web để trống, vì câu đó nghĩa là đã khám.
4. Form đơn thuốc `Form_DonThuoc_Viet_Y.docx` chưa được gửi.
