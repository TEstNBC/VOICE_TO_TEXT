# T48: "(tham khảo)" là tham chiếu, chặn nốt số đích và số cũ

Trạng thái: người dùng đã duyệt (24/12/2026). Người dùng chốt: "(tham khảo)" coi là số tham chiếu, giống "(tham chiếu)".

## Lỗi trên `main` (e25eb9c)
| Nguồn | Hiện ghi | Đúng |
|---|---|---|
| `HA: 120/80 (tham khảo)` | huyết áp chung 120/80 | trống, giữ ở dòng tham chiếu |
| `HA T: 126/78 (tham khảo)` rồi `HA T: 115/74` | trái 126/78 | trái 115/74, tham chiếu 126/78 |
| `Trán: 36,6 (tham khảo)` rồi `Trán: 37,2` | trán 36,6 | trán 37,2, tham chiếu 36,6 |
| `SpO2: 95% (tham khảo)`, `Nhịp tim: 75 (tham khảo)` | số đo | tham chiếu |
| `HA đích: 120/80`, `HA lần trước: 170/100` | huyết áp chung | trống |
| `Lần trước đo được HA T: 170/100, P: 160/90` | số đo hai tay | trống |
| `Đau đầu từ hôm qua HA T: 150/90, P: 145/85` | trống | đủ hai tay |

## Cách sửa
- Nhãn "tham khảo" ở mọi chỗ "tham chiếu" được nhận làm nhãn của con số (sau số, trước số, trong ngoặc, có cặp T/P) thì xử lý giống hệt: không lấy làm số đo, giữ lại ở dòng "Tham chiếu ghi trong nguồn".
- Chữ "tham khảo" trong lời kể ("tham khảo ý kiến", "tham khảo thêm bác sĩ") không phải nhãn.
- Huyết áp chung: số đích hoặc số cũ đứng sát trước con số thì bỏ. `HA: 130/80, đích 120/80` vẫn ra 130/80.
- Dòng "HA T: ..., P: ...": cho phép động từ đo giữa cụm số cũ và nhãn ("đo được", "ghi nhận", "tự đo").
- "từ hôm qua", "từ tuần trước" là lời kể thời điểm, không phải số cũ.

## Không được
Đổi kết quả của phiếu chuẩn không có chữ "tham khảo"; đụng giao diện; thêm thư viện; file từ 200 dòng.

## Nghiệm thu
Test mọi câu trên cả ở bản nháp và file Word; so ngẫu nhiên với `main`; reviewer độc lập; lint, test, build đạt. Test cũ khẳng định "(tham khảo)" là số đo được đổi theo quyết định trên.