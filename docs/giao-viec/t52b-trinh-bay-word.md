# T52b: lỗi trình bày trong file Word tìm thấy khi chạy thử ca giả

| Lỗi | Đúng |
|---|---|
| Ca thiếu nhiều mục: bảng PI (bảng nổi) chen giữa câu của mục (f) ở trang 3 | Bảng nằm trọn dưới tiêu đề (e), câu (f) liền mạch |
| Thừa một trang trắng trước trang xác nhận | Không có trang trắng, trang xác nhận vẫn bắt đầu trang mới |
| `BMI 23.0` | `BMI 23,0` ở cả bản nháp và Word |
| Không có cân nặng: ô Thể trọng còn chữ mẫu `kg (+ dư cân/-thiếu cân kg)` | `[BS điền]` như ô Chiều cao |
| Ô `[chưa có trong nguồn]` không tô vàng | Tô vàng như `[trống]` |

Không xoá chữ nào của mẫu ở mục 7-12 (người dùng đã chốt). Không đụng `lib/merge` ngoài chỗ định dạng BMI.
Nghiệm thu: xem PDF do Word xuất của 3 ca giả, reviewer, lint, test, build đạt.