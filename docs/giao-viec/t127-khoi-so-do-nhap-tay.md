# T127: khối "Số đo" trên màn hình bác sĩ (nhập tay)

Làm sau khi PR T126 đã merge. Đây là nền cho máy PI (T129), máy huyết áp và số đo nghe từ mic. Kế hoạch chung: `docs/03-san-pham/ke-hoach-giai-doan-moi.md`.

## Vấn đề
Huyết áp, nhiệt độ, PI hiện chỉ lấy được khi có trong chữ viết tay hoặc ghi chú. Chưa có chỗ nhập thẳng từng số, nên máy đo cũng chưa có chỗ để đưa số vào.

## Thiết kế đã chốt

### Dữ liệu
Thêm `measures` vào bản nháp của ca (`hooks/use-case-drafts.js`), chỉ nằm trong bộ nhớ trang như các nguồn khác:

```js
{
  bp: { left: { sys, dia, hr }, right: { sys, dia, hr } },
  spo2,
  thermals: { forehead, palm, sole },
  pi: { phoi: { left: { pi, pr }, right: { pi, pr }, wave }, /* 8 kinh, khóa theo VIET_Y_PI_MERIDIANS */ }
}
```
- Mỗi số là `{ value, source, at }`; `source` là `"nhap_tay"`, `"may_do"` hoặc `"ghi_am"`. `wave` là chữ bác sĩ gõ. Chưa nhập thì `null`.
- Logic thuần để ở `lib/measures/`: tạo rỗng, đặt giá trị, kiểm khoảng, áp vào `boTuChuan`.
- Nhận cả dấu phẩy và dấu chấm thập phân, hiện bằng dấu phẩy.

### Kiểm lỗi gõ
Ngoài khoảng thì hiện "Kiểm tra lại số" cạnh ô và chưa đưa vào nháp. Đây là chặn gõ nhầm, không phải ngưỡng bệnh:
tâm thu 50–300, tâm trương 20–200 và nhỏ hơn tâm thu, nhịp tim và PR 20–250, SpO2 50–100, nhiệt 25–45, PI lớn hơn 0 tới 30.
Huyết áp chỉ vào nháp khi có đủ tâm thu và tâm trương của tay đó.

### Vào bản nháp
- `composeLocalDraft` và `composeVietYDraft` nhận thêm `measures`. Không truyền thì kết quả giống hệt hiện nay.
- Ô nào có trong `measures` thì dùng số đó thay số đọc từ chữ. Ô không có thì giữ cách đọc cũ.
- Số nhập khác số trong ghi chú: nháp dùng số nhập, khối Số đo hiện "Ghi chú ghi 130/85, khác số vừa nhập".
- Dòng 4a, 4d, 4e giữ đúng cách viết hiện nay để bộ đọc Word không phải sửa.
- Bấm gộp bằng AI hoặc nhận nháp Claude xong thì số trong `measures` vẫn còn đúng trong nháp. Số đo không gửi cho AI.
- `useAutoDraft` ghép lại khi `measures` đổi. Luật giữ chữ bác sĩ đã sửa không đổi.

### Giao diện
- Component mới trong `components/doctor/`, đặt ngay sau khối lời trao đổi, tiêu đề "Số đo".
- Ba phần: Huyết áp (Trái, Phải) và SpO2; Nhiệt độ (trán, lòng bàn tay, lòng bàn chân); PI (bảng 8 dòng, mặc định thu gọn).
- Ô số dùng `inputMode="decimal"`, cao ít nhất 44px, có nhãn đọc được bằng trình đọc màn hình, dùng được ở 360px không cuộn ngang cả trang.
- Cạnh mỗi số hiện nguồn: "gõ tay", "máy đo", "nghe từ mic".
- Ca đang khóa thì không sửa được. Đổi ca thì hiện số của ca mới.

## Không làm
Không nối máy đo, không đọc từ mic, không lưu database, không lưu vào trình duyệt, không log số đo. Không thêm thư viện. Mỗi tệp code dưới 200 dòng.

## Test bắt buộc (dữ liệu giả)
1. Không có `measures`: nháp giống hệt trước khi sửa.
2. Nhập đủ: 4a, 4d, 4e trong nháp đúng; đọc lại bằng `parseDraftForVietYTemplate` ra đúng từng ô, Trái và Phải không đổi chỗ.
3. Chỉ nhập tay Trái: tay Phải vẫn trống.
4. Ghi chú có 130/85, nhập 128/82: nháp ra 128/82 và có cảnh báo khác nhau.
5. `36,5` và `36.5` như nhau; `365` bị chặn.
6. Gộp AI xong: số đo còn nguyên.
7. Ca khóa không đổi được; đổi ca không lẫn số.

## Xong khi
`npm run lint`, `npm test`, `npm run build` đạt. Cập nhật `docs/nhat-ky.md`. Người dùng gõ số giả, thấy vào đúng ô trên tờ Word.

Không commit, không push.
