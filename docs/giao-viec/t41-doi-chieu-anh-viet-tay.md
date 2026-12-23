# T41: đối chiếu đúng ảnh viết tay đã đọc và báo khi chưa tick "đã che"

## Vấn đề
1. Đọc nhiều ảnh, ảnh đầu lỗi nhưng ảnh khác đọc được: ảnh đầu vẫn bị gửi lên dù server không có phần chữ của nó để so.
2. Hai ảnh khác nhau nhưng trùng tên và cỡ bị coi là cùng một ảnh.
3. Ảnh đã đọc nhưng bác sĩ bỏ tick "đã che": ảnh không được gửi mà giao diện im lặng.

## Sửa
- `hooks/use-handwriting-ocr.js`: thay khoá tên + cỡ bằng ghi nhớ đúng mảng `files` lúc đọc (`commitFiles` luôn đặt mảng mới) và tệp 1 nếu nó ra chữ (server chỉ so với phần "Tệp 1", nên không lấy tệp khác thay). `getFirstFile()` trả tệp đó khi mảng hiện tại chính là mảng đã đọc, ngược lại trả null. Dọn ref khi rời màn hình.
- Logic chọn tệp là hàm thuần trong `lib/agents/agent-run-request.js` để test được.
- `buildUnreadFileWarnings`: có tệp đã đọc nhưng chưa tick thì báo "Chưa đối chiếu ảnh: chưa xác nhận đã che họ tên và số điện thoại." cho A2/A3 tương ứng. Tệp chưa đọc thì chỉ báo câu "chưa đọc"; riêng A3 nói rõ tệp 1 chưa ra chữ hoặc danh sách đã đổi. Nguồn trống thì không báo.

## Không được
Gửi ảnh chưa tick "đã che". Đổi server hoặc nút Gộp cũ. Thêm thư viện. File vượt 199 dòng.

## Nghiệm thu
Test mới `test/doi-chieu-anh-viet-tay.test.js`: ảnh đầu lỗi; ảnh đầu đọc ra chữ trống; mọi ảnh đọc được; đổi danh sách sau khi đọc; hai ảnh trùng tên và cỡ; chưa tick ở từng nguồn. Lint, test, build đạt.
