# T129: nối máy PI Contec CMS70A vào khối "Số đo"

Làm sau khi PR T127 đã merge **và** người dùng đã thử `docs/06-design/thu-may-pi-cms70a.html` với máy thật. Chưa thử thì dừng, báo lại.

## Nguồn để chuyển code
`docs/06-design/thu-may-pi-cms70a.html`:
- PHẦN 1 (giao thức, thống kê): đã so khớp với code Python gốc trên dữ liệu giả lập. Chuyển nguyên logic, không viết lại.
- PHẦN 2 (kết nối cổng COM): chuyển thành hook.
- Nếu người dùng đã sửa `PI_CHIA` sau khi thử máy thật thì dùng số mới.

## Thiết kế đã chốt
- `lib/measures/cms70a-protocol.js`: hai lớp giải mã, lệnh gửi máy, `thongKe`. Hàm thuần, không đụng trình duyệt.
- `hooks/use-cms70a.js`: kết nối, giữ kết nối, đo 60 giây, hủy, ngắt. Dùng `navigator.serial`, không thêm thư viện.
- Giao diện nằm trong phần PI của khối Số đo:
  1. Nút "Kết nối máy PI". Trình duyệt không hỗ trợ thì ẩn nút, hiện "Dùng Chrome hoặc Edge trên máy tính"; vẫn nhập tay được.
  2. Chọn vị trí: 8 kinh và bên Trái hoặc Phải. Ghi rõ tên ngón như trong mẫu Word.
  3. Nút "Bắt đầu đo": đếm ngược 60 giây, vẽ sóng trực tiếp.
  4. Xong thì hiện 4 số của PI: cuối cùng, trung bình, thấp nhất, cao nhất. **Người đo bấm chọn số nào ghi vào bệnh án**, vì phòng khám chưa chốt. Không chọn sẵn.
  5. PR ghi cùng loại số với PI vừa chọn. SpO2 chỉ ghi vào 4a khi người đo bấm "Dùng số SpO2 này".
- Số ghi vào `measures` với `source: "may_do"`. Vị trí đã có số thì hỏi trước khi thay.
- Cột Sóng: bác sĩ xem hình rồi tự gõ. Code không tự kết luận "không đều".
- Không lưu dữ liệu sóng, không gửi lên server, không log số đo.

## Phải xử lý
- Rút cáp, tắt máy, 5 giây không có dữ liệu: bỏ lần đo, không ghi số, báo đo lại.
- Kẹp lỏng, không có số hợp lệ: không ghi số.
- Đổi ca hoặc ca bị khóa khi đang đo: hủy lần đo, số không rơi sang ca khác.
- Cổng đang bị chương trình khác giữ: báo tắt chương trình đó.
- Rời trang: gửi lệnh dừng và đóng cổng.
- Kiểm `Permissions-Policy` trong `next.config.mjs` không chặn `serial`.

## Test bắt buộc
Giải mã hai kiểu gói; gói bị cắt đôi, byte rác, thiếu byte; số không hợp lệ thành `null`; thống kê 4 số; đổi ca khi đang đo; ghi đúng kinh và đúng bên; cổng giả lập bị rút giữa chừng.

## Xong khi
Lint, test, build đạt, cập nhật `docs/nhat-ky.md`. Người dùng đo một ngón bằng máy thật: số trên web khớp màn hình máy, vào đúng ô trong Word.

Mỗi tệp code dưới 200 dòng. Không commit, không push.
