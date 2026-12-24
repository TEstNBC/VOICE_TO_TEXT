# T47: đọc hai tay viết gọn, chặn số đích, tự điền ngày khám

Trạng thái: đã làm xong (24/12/2026).

## Lỗi trên `main` (ff2a7f0)
| Nguồn | Hiện ghi | Đúng |
|---|---|---|
| `HA T/P: 130/80 / 125/80` | huyết áp phải 130/80 | trái 130/80, phải 125/80 |
| `HA T: 150/90, đích P: 120/80` | huyết áp phải 120/80 | phải trống |
| `Tay trái 130/80, tay phải 125/80` (không có `:`) | không đọc được | trái 130/80, phải 125/80 |
| `Ngày khám: 24/12/2026` | không vào bản nháp, ô Ngày trong Word là `[BS điền]` | có ở mục 1 và ô Ngày |

## Cách sửa
- Huyết áp: `T/P: a / b` ghi trái trước, phải sau; `P/T:` thì ngược lại. Thiếu một cặp hoặc không rõ thì để trống cả hai.
- Dòng không mở đầu bằng "Tay ..." cũng theo nguyên tắc T44: có chữ chỉ số đích hoặc số cũ trước nhãn tay thì tay đó để trống.
- Nhãn tay không có `:` chỉ nhận khi ngay sau là một cặp huyết áp hợp lệ.
- Ngày khám: chỉ lấy khi nguồn ghi rõ nhãn "Ngày khám" và ngày có thật, đủ ngày/tháng/năm. Không lấy ngày sinh, ngày tái khám, ngày khám trước, ngày xét nghiệm. Các nguồn ghi ngày khác nhau thì để trống. Không tự lấy ngày hôm nay.
- Có ngày thì thêm "Ngày khám: ..." vào mục 1 của bản nháp; không có thì giữ nguyên mục 1 như hiện tại.

## Không làm ở đây
Nhãn "(tham khảo)": chờ người dùng trả lời là số đo hay tham chiếu, giữ nguyên hành vi. Không đụng giao diện (T46).

## Nghiệm thu
Test mọi câu ở trên và câu phủ định; phiếu chuẩn mỗi tay một dòng giống hệt bản cũ; file dưới 200 dòng; reviewer độc lập; lint, test, build đạt.

## Quy tắc đã chốt khi làm
- Dòng "HA T: ..., P: ...": chữ số cũ/số đích chỉ bỏ số khi đứng sát nhãn tay, hoặc cả mệnh đề liền trước/sau chỉ là cụm đó. Lời kể khác không làm mất số.
- `HA T/P: a / b` chặt hơn: có chữ số cũ/số đích cùng mệnh đề phía trước hoặc ở phía sau thì để trống.
- Dòng "Tay trái/phải ..." giữ luật T44.
- Ngày khám chỉ nhận khi mệnh đề đúng dạng "Ngày khám" + ngày (có thể kèm giờ, thứ); dưới tiêu đề lịch hẹn hoặc lần khám trước thì để trống.
