# T44: đọc đúng khi nhiều chỉ số nằm chung một dòng

Trạng thái: đã làm xong (24/12/2026), reviewer độc lập QUA ở lần soát thứ ba.

## Lỗi trên `main` (b6ead8f, đã chạy thử)
| Nguồn | Bản nháp hiện ghi | Đúng |
|---|---|---|
| `Nhịp tim T: 63 \| HA tay phải: 104/65` | nhịp tim P 104 | nhịp tim P trống |
| `Nhịp tim T: 82, HA P: 112/72` | nhịp tim P 112 | nhịp tim P trống |
| `Tay phải: Nhịp tim: 62 \| Tay T: 103/64` | huyết áp P 103/64 | huyết áp T 103/64 |
| `Tay trái: 115/74 \| Tay phải: 112/72` (cũng với dấu `,`) | mất 112/72 | T 115/74, P 112/72 |
| `Tay phải: 112/72 \| Nhịp tim: 84 \| Tay trái: 115/74 \| Nhịp tim: 82` | mất cả tay trái | đủ hai tay |

## Nguyên nhân
- `viet-y-extractor.js` `extractVitals4a`: mẫu nhịp tim T/P nhảy qua tối đa 50–70 ký tự nên vượt sang mục huyết áp, rồi lấy tâm thu làm nhịp tim. Mẫu huyết áp cũng nhảy tương tự.
- `viet-y-phieu-parser.js` `parsePhieuVitals`: bên tay chỉ lấy ở đầu dòng rồi áp cho mọi ô `|` phía sau, kể cả ô ghi bên khác.

## Hướng sửa
- Nhịp tim không bao giờ lấy số có `/` ngay sau; không nhảy qua từ khoá chỉ số khác.
- Ô `|` có ghi bên riêng thì đổi bên từ ô đó trở đi.
- Chỗ mơ hồ thì để trống, không ghi sai.
- Kèm theo từ T43: `HA T: 126/78, P: 120/80 (tham chiếu)` áp nhãn cho cả hai bên.

## Không được
Đổi kết quả của phiếu chuẩn (mỗi tay một dòng). Thay thiết kế M0/M1/M2 của T42. Thêm thư viện. File từ 200 dòng (extractor đang 185).

## Nghiệm thu
Test mọi câu ở bảng trên; so ngẫu nhiên với bản cũ trên phiếu chuẩn phải giống hệt; reviewer độc lập; lint, test, build đạt.

## Quy tắc đã chốt khi làm
- Số của tay kia trên cùng dòng chỉ được nhận khi từ đầu dòng tới mục đó toàn thành phần đã biết (danh sách cho phép ở `viet-y-vitals-trust.js`). Có chữ lạ thì để trống.
- Phần đuôi dòng có chữ chỉ số cũ hoặc số đích (lần trước, hôm qua, đích, tiền sử...) thì tay kia cũng để trống.
- Dòng có cả hai tay và một nhịp tim không ghi bên: ghi vào nhịp tim chung.
