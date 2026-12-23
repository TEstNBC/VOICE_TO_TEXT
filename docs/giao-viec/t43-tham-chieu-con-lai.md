# T43: các dạng tham chiếu còn lại

Tiếp T42 (xem `t42-giu-so-tham-chieu.md`, đọc phần "Cách làm" trước). Số tham chiếu luôn được giữ để so sánh, không bao giờ thành số đo.

## Phần A: nhận thêm dạng nhãn (`lib/merge/viet-y-labeled-reference*.js`)
- Nhãn đứng TRƯỚC số: `HA (tham chiếu): 126/78`, `SpO2 (tham chiếu): 95%`, `Tham chiếu HA: 126/78`.
- Nhãn sau: `(tham chiếu WHO)`, `(trị số tham chiếu)`, `(giá trị tham khảo)`; có `,`, `.` hoặc `-` chen giữa số và nhãn.
- Đơn vị: `oC`, `0C`, `℃`, `mm/Hg`, `mmol / L`, `mmol/lít`, `lần / phút`, `lần`, `ck/ph`.
- `120/80 ± 10 (tham chiếu)`: ghi nguyên `120/80 ± 10`, không ghi "10 mmHg".
- Giữ nguyên `115/74 (Tham chiếu: 126/78)`: 115/74 vẫn là số đo. Không đổi thiết kế M0/M1/M2, không sửa bộ đọc gốc.

## Phần B: hiện tham chiếu nhiệt lưu (màn hình và Word)
- Bảng nhiệt trên tờ mẫu và file Word phải hiện dòng `Tham chiếu ghi trong nguồn (để so sánh, không phải số đo): ...` của mục 4d, tách rõ khỏi cột số đo.
- Không có tham chiếu thì màn hình và Word giống hệt trước. Dùng được ở 360px.

## Nghiệm thu
Test mới cho từng phần: `test/viet-y-tham-chieu-dang-khac.test.js` (A), `test/viet-y-tham-chieu-nhiet-luu.test.js` (B). Lint, test, build đạt.
