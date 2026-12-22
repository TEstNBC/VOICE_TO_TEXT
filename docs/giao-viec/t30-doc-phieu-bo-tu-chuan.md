# T30: sửa hàm đọc phiếu Bộ tứ chuẩn KCB Việt Y (kiểu B đọc đúng dữ liệu)

Đọc `AGENTS.md`, `lib/merge/viet-y-extractor.js` (189 dòng), `lib/merge/viet-y-draft-composer.js`, `lib/merge/pii-and-rx-guard.js`, và hai test hiện có dùng hàm này: `test/viet-y-guard-regression.test.js`, `test/viet-y-merge-and-docx.test.js` (**không được làm hỏng chúng**).

## Vấn đề (đã tái hiện bằng `composeVietYDraft`)
Với phiếu dạng dưới đây (dữ liệu GIẢ), hàm `extractVietYClinicalData` đọc **sai hoặc bỏ sót**:

```
[BỘ TỨ CHUẨN KCB VIỆT Y]
1. Chuẩn I - Huyết áp & Nhịp tim (Tham chiếu WHO Nữ 40-49: 126/78, mạch 70-75)
- Tay trái: 115/74 mmHg | Nhịp tim: 82 lần/phút
- Tay phải: 112/72 mmHg | Nhịp tim: 84 lần/phút
- SpO2: 98%
2. Chuẩn II - Nội môi
- Glucose huyết: 6.4 mmol/L (Tham chiếu: 6 - 8 mmol/L)
- pH nước tiểu: 6.8 | pH nước bọt: 6.9 (Tham chiếu: 7.00 - 7.45)
3. Chuẩn III - Nhiệt độ dòng nhiệt
- Đầu: 36.4°C | Tay: 36.1°C | Bụng: 36.6°C | Chân: 35.9°C
- Ghi chú: Đầu mát, lòng bàn tay ấm, bụng hơi nóng
4. Chuẩn IV - Chỉ số lưu lượng thẩm thấu máu (PI) & PR
- Tay:
  * Phổi (Ngón cái): PI Trái 6.2 / Phải 5.8 | PR Trái 82 / Phải 82
  * Tâm bào (Ngón giữa): PI Trái 5.4 / Phải 5.7 | PR Trái 84 / Phải 83
  * Đại tràng (Ngón trỏ): PI Trái 4.9 / Phải 5.1 | PR Trái 82 / Phải 84
- Chân:
  * Can tỳ (Ngón cái): PI Trái 5.1 / Phải 5.4 | PR Trái 81 / Phải 83
  * Dạ dày (Ngón kế cái): PI Trái 4.2 / Phải 4.0 | PR Trái 82 / Phải 82
  * Thận (Ngón giữa): PI Trái 3.5 / Phải 3.7 | PR Trái 83 / Phải 83
5. Tóm lược bệnh chứng
- Mạch: Phù hoạt sác nhẹ
- Triệu chứng: Đầy bụng khó tiêu, ngủ chưa sâu giấc, mỏi vai gáy
- Ưu tiên xử lý: Điều hòa tiêu hóa (dạ dày), ổn định huyết áp, cải thiện giấc ngủ và tập thở
```

| Mục | Hàm đang ra | Đúng |
|---|---|---|
| Áp huyết | `bpGeneral = "126/78"` (lấy nhầm **số tham chiếu WHO** ở dòng tiêu đề) | `bpLeft "115/74"`, `bpRight "112/72"` |
| Nhịp tim | T 82 (đúng một phần) | T 82, P 84 |
| Glucose | `value "6"` | `value "6.4"`, `unit "mmol/L"` |
| Nhiệt 3 vùng | trống | Trán(Đầu) 36.4 (< min, "low"), Lòng bàn tay(Tay) 36.1 (normal), Lòng bàn chân(Chân) 35.9 (normal) |
| PI 8 kinh | trống | 6 kinh (xem dưới) |
| Mạch | trống | `pulseSummary "Phù hoạt sác nhẹ"` |
| Ưu tiên | trống | `riskPriority { text: "Điều hòa tiêu hóa (dạ dày), ổn định huyết áp, cải thiện giấc ngủ và tập thở", source: "viết tay" }` |

## Nguyên nhân gốc đã tìm thấy (sửa các điểm này)
1. **Áp huyết lấy số tham chiếu:** `bpGeneral` dùng `[^.\n;]{0,40}?(\d{2,3}\/\d{2,3})` bắt số đầu tiên sau "Huyết áp", kể cả số nằm trong ngoặc `(Tham chiếu ... 126/78 ...)` hoặc sau chữ "WHO"/"Tham chiếu"/"Ref". **Quy tắc cứng:** mọi giá trị đo phải bỏ qua phần trong ngoặc có chữ "Tham chiếu"/"tham chiếu"/"WHO"/"Ref"/"BT". Tuyệt đối không để số tham chiếu trở thành kết quả đo; thà để trống `[chưa có trong nguồn]` còn hơn số sai.
2. **Glucose bị cắt ở dấu thập phân:** `gluRe = /(?:Glucose...)([^.\n]*)/` dừng ở ký tự `.` của "6.4". Phải cho phép dấu chấm nằm giữa hai chữ số (ví dụ dừng ở `\.(?!\d)` hoặc dùng `[^\n]*` rồi cắt đúng). Ngữ cảnh `context` không được lấy từ phần "(Tham chiếu: ...)".
3. **Định dạng mới chưa được hỗ trợ:** nhiệt `Đầu: 36.4°C | Tay: 36.1°C | Bụng: 36.6°C | Chân: 35.9°C` (ánh xạ Đầu→Trán, Tay→Lòng bàn tay, Chân→Lòng bàn chân; "Bụng" không có ô nên bỏ qua khỏi 3 vùng); PI dạng `Phổi (Ngón cái): PI Trái 6.2 / Phải 5.8 | PR Trái 82 / Phải 82` và kinh gom dưới nhãn `- Tay:` / `- Chân:`; mạch và "Ưu tiên xử lý:" (đồng nghĩa với "Ưu tiên cắt nguy cơ", chỉ chấp nhận khi nằm trong khối "Tóm lược bệnh chứng" hoặc cùng dòng có dấu hai chấm).

## Cách làm
- `lib/merge/viet-y-extractor.js` đã 189 dòng nên **không thêm logic dài vào đó**. Tạo file mới `lib/merge/viet-y-phieu-parser.js` (dưới 200 dòng) với các hàm đọc định dạng phiếu mới, trả đúng hình dạng dữ liệu mà `extractVietYClinicalData` đang trả (`bpLeft/bpRight/hrLeft/hrRight/spo2`, `phUrine/phSaliva/glucose`, `thermals`, `piMeridians`, `pulseSummary`, `riskPriority`). Trong `viet-y-extractor.js` chỉ thêm đoạn gọi/gộp ngắn: ưu tiên kết quả của parser phiếu khi có, rơi về cách đọc cũ khi parser không tìm thấy (các định dạng cũ vẫn chạy như trước).
- Vẫn áp `maskResidualPii` và `guardSnippet` như hiện nay cho mọi đoạn văn bản tự do (ghi chú, mạch, ưu tiên). Không bịa dữ liệu; không tự đánh giá cao/thấp ngoài logic `status` sẵn có.
- Kinh PI: `piMeridians` giữ đúng khóa `VIET_Y_PI_MERIDIANS` (`phoi, tamBao, daiTrang, canTy, daDay, than`), mỗi kinh có `left`/`right` qua `parsePiSide` (cờ low/high theo min/max sẵn có), `prLeft`, `prRight`. Kinh nào vắng (Cơ tim, Mật) thì không có trong mảng.
- Không đổi hành vi `viet-y-draft-composer.js`. Không thêm thư viện, không `console.*`, không `process.env`. Comment tiếng Việt chỗ quan trọng.

## Nghiệm thu
`npm run lint`, `npm test` (hai test viet-y hiện có và mọi test khác phải còn đạt) và `npm run build` đạt. Tự kiểm bằng cách gọi `extractVietYClinicalData({ handwritingText: <phiếu trên> })` rồi `composeVietYDraft(...)` và xác nhận bảng "Đúng" ở trên. Báo cáo cuối tiếng Việt, ngắn: file đã sửa/tạo, kết quả lint/test/build, điều chưa kiểm chứng.
