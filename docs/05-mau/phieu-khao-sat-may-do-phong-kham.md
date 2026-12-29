# Phiếu khảo sát máy đo tại phòng khám

Mục đích: biết máy đo huyết áp và máy đo chỉ số xuất dữ liệu ra bằng cách nào, để chọn cách lấy dữ liệu (dây hoặc Bluetooth) cho trợ lý bác sĩ. Chỉ khảo sát, chưa viết mã.

## Quy tắc khi đi khảo sát
- Chỉ ghi thông tin MÁY. KHÔNG ghi, KHÔNG chụp kết quả đo của bệnh nhân thật, không tên, không SĐT.
- Chụp ảnh nhãn máy và các cổng cắm (mặt sau, mặt hông). Ảnh để trong thư mục riêng của bạn, không đưa vào repo (`AGENTS.md`).
- Chưa biết thì ghi "chưa rõ", không đoán. Mỗi máy điền một phiếu.

## A. Nhận diện máy
| Mục | Điền |
|---|---|
| Loại máy (huyết áp / đường huyết / SpO2 / khác) | |
| Hãng, tên model (đọc trên nhãn) | |
| Số seri (có thể bỏ qua) | |
| Năm mua, còn bảo hành không | |
| Ai phụ trách máy ở phòng khám (chức danh, không cần tên) | |

## B. Cách máy xuất dữ liệu
Đánh dấu những gì máy có:
- [ ] Màn hình chỉ hiện số, không xuất gì (chỉ đọc bằng mắt)
- [ ] Cổng USB. Loại cổng: A / B / Micro / Type-C
- [ ] Cổng nối tiếp (RS-232, đầu 9 chân) hoặc LAN
- [ ] Bluetooth. Có nút ghép đôi không, tên thiết bị hiện khi dò là gì
- [ ] Wi-Fi
- [ ] Khe thẻ nhớ / ổ USB (xuất tệp)
- [ ] Máy in kèm (in phiếu kết quả)
- [ ] Phần mềm đi kèm trên máy tính (tên phần mềm, hãng)

Nếu có phần mềm đi kèm: nó xuất được tệp (Excel, CSV, PDF) hay gửi sang hệ thống khác không?

## C. Giao thức và tài liệu
| Mục | Điền |
|---|---|
| Hãng có tài liệu kỹ thuật cổng giao tiếp (SDK, protocol, HL7, ASTM, GDT...) không | |
| Người bán hoặc hãng liên hệ được qua đâu (tên đơn vị, không ghi số cá nhân) | |
| Máy có chế độ "chia sẻ dữ liệu" bật trong menu không | |
| Máy có app điện thoại riêng không (tên app) | |

## D. Dữ liệu máy cho ra (dùng số giả, không dùng số bệnh nhân)
- Một lần đo cho ra những chỉ số nào (ví dụ SYS, DIA, mạch, thời gian đo)
- Định dạng thấy được: số trên màn hình / dòng chữ in / tệp
- Có kèm mã bệnh nhân hoặc chỉ có số đo không
- Máy lưu được bao nhiêu lần đo trong bộ nhớ, đọc lại được không

## E. Môi trường phòng khám
| Mục | Điền |
|---|---|
| Máy tính đặt cạnh máy đo: hệ điều hành, có cổng USB trống, có Bluetooth không | |
| Máy tính đó có nối Internet và dùng chung với việc khác không | |
| Phòng khám cho phép cắm thiết bị mới hoặc cài phần mềm không (hỏi ai) | |

## F. Đánh giá nhanh sau khi điền
Chọn một:
1. Có tài liệu giao thức hoặc xuất tệp được: làm được, làm tiếp.
2. Chỉ có Bluetooth/USB nhưng không có tài liệu: cần hỏi hãng trước, chưa nên làm.
3. Chỉ hiện số trên màn hình: tạm nhập tay, hoặc chụp ảnh màn hình cho AI đọc (cần pháp lý duyệt khi dùng dữ liệu thật).

## G. Gửi lại
Gửi phiếu đã điền và ảnh nhãn/cổng cho người phụ trách dự án. Việc dùng dữ liệu thật phải có người phụ trách pháp lý duyệt trước (`AGENTS.md`, mục dữ liệu).
