# T52a: lỗi đọc số tìm thấy khi chạy thử ca giả

Nguyên tắc: không chắc thì để trống; số đích, tham chiếu, số cũ không bao giờ thành số đo; câu đang đọc đúng không được mất số.

| Nguồn | Hiện ra | Đúng |
|---|---|---|
| `Đường huyết đích: 6,0 mmol/L` rồi `Glucose huyết: 8,4 mmol/L` | 6,0 | 8,4 |
| `Đường huyết lần trước: 9,2` / `hôm qua: 11,2` | số đo | trống |
| `Cơ tim: PI Trái 3,45 (đích 4,0) / Phải 9,05` (cả `(lần trước 4,0)`, `(thấp)`) | mất cả hàng | 3,45 / 9,05 |
| `Đầu: (trống) \| Tay: 36,25°C \| Chân: [35,9?]` | mất số chân, phụ lục ghi vùng Đầu | chân [35,9?], phụ lục ghi Chân |
| `Ưu tiên xử lý: theo dõi huyết áp và đường huyết` | bị lọc | giữ câu |

Bộ lọc chẩn đoán và kê đơn: chỉ cho qua câu theo dõi chỉ số. Mọi câu chẩn đoán, thuốc, liều vẫn phải bị chặn.
Không đụng `lib/word-export`, giao diện.
Nghiệm thu: test giá trị thật, so ngẫu nhiên với `main`, reviewer, lint, test, build đạt.