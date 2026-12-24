# T45: sửa file Word xuất ra (mạch lý, khung tham chiếu, ngày, cảnh báo mục 7)

Trạng thái: người dùng đã duyệt (24/12/2026).

## Lỗi thấy trên file Word thật của CA-001
1. Mục 5, bảng Lục bộ: in "Phù sác", "Phù đoản", "Phù", "Trầm án h.lực" có sẵn trong mẫu dù nguồn không có dữ liệu mạch (`fillPulseTable` trả nguyên mẫu).
2. Mục 4d: khung tham chiếu nhiệt bị bảng nhiệt (bảng nổi, `w:tblpPr`) chen giữa tiêu đề và nội dung.
3. Bảng nhiệt: chữ "NHÁP: ..." ở cột YBS Nhận xét bị cắt ở mép phải.
4. Ô "Ngày:" ghi giờ khám 08:30.
5. "Chiều cao: 1m" có sẵn trong mẫu, trông như số đo.

## Cách sửa
1. Không có dữ liệu mạch: mọi ô kết quả mạch có sẵn thành `[BS điền]` tô vàng: 5710399F, 47A2CC59, 368380E5, 2242ABBD, 4037AC5D, 33F23B9E, 51209852, 638933B1. Có dữ liệu: ô Trái và ô Phải của Lục bộ giữ cách điền hiện tại, 6 ô thốn/quan/xích vẫn thành `[BS điền]` vì nguồn không ghi riêng từng bộ. Giữ nguyên nhãn và chữ gợi ý (Phù án, Trung án, Trầm án, T, QT).
2. Tiêu đề và nội dung khung tham chiếu luôn nằm liền nhau, không bị bảng nổi chen.
3. Ghi chú nháp hiện đủ chữ trong ô.
4. "Ngày:" chỉ điền khi có ngày thật; không có thì `[BS điền]`. Không lấy giờ khám.
5. Không có chiều cao: `[BS điền]`.
6. Đầu mục 7 (đoạn 60BBFA76) thêm một dòng nổi bật: "Mẫu chung, bác sĩ phải chọn và gạch bỏ phần không áp dụng". Mục 7 đến 12 không xoá, không sửa chữ nào của mẫu.

## Không được
Sửa file mẫu .docx; đụng `lib/merge` (T44) hay giao diện (T46); thêm thư viện; file từ 200 dòng.

## Nghiệm thu
Test từng mục, có và không có dữ liệu; chữ mục 7 đến 12 giống hệt mẫu ngoài dòng cảnh báo; soát bố cục bằng bản render nếu máy có công cụ; reviewer độc lập; lint, test, build đạt.