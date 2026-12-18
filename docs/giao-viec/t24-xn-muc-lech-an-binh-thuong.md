# Giao việc T24: xếp chỉ số xét nghiệm bất thường theo % mức lệch & nút ẩn/hiện chỉ số bình thường

Đọc `AGENTS.md` trước (tiếng Việt, một việc nhỏ, dữ liệu giả, không thêm thư viện, mọi file `< 200` dòng, không push `main`, không tự merge).

## 1. Vấn đề
1. Hệ thống hiện giới hạn `LAB_MAX_ROWS = 50` (và `MERGE_MAX_LAB_ITEMS = 50`, `WORD_MAX_LAB_ITEMS = 50`), `LAB_MAX_TOKENS = 4096`. Khi đọc *"Thẻ kết quả toàn diện"* 4 trang PDF (61 chỉ số), ít nhất 11 chỉ số cuối bị cắt mất hoặc JSON bị đứt gây lỗi `422`.
2. Bảng chỉ số trên giao diện bác sĩ đang hiển thị theo thứ tự thô, chưa ưu tiên **chỉ số bất thường lệch mạnh nhất lên dòng đầu**, chưa nhận diện chỉ số sát biên và chưa mặc định **ẩn các chỉ số bình thường** (có nút bấm Hiện/Ẩn cho bác sĩ).

## 2. Phạm vi
- **Làm:** Nâng giới hạn lên `100` chỉ số / `8192` tokens; hỗ trợ ghép cột `"Hệ thống · Mục kiểm tra"`; thêm module thuần `lib/labs/lab-priority.js` tính `% mức lệch` & sát biên; tách UI hiển thị kết quả với chế độ mặc định ẩn chỉ số bình thường + nút Hiện/Ẩn (kèm thông báo rõ khi có `0` chỉ số bình thường); rút `lib/labs/lab-service.js` xuống `< 200` dòng.
- **KHÔNG làm:** Không thêm cờ thứ 5 vào `classifyLabValue` (phải giữ nguyên 4 giá trị `"high" | "low" | "normal" | "unknown"`), không đổi thứ tự bên trong `attachComputedLabFlags`, không thêm key thứ 5 vào output `parseAiLabJson`, không thêm thư viện mới.

## 3. Thiết kế đã chốt

### 3.1 Nâng giới hạn & chuẩn hóa cột Hệ thống
- `lib/labs/constants.js` (`< 60` dòng):
  - `LAB_MAX_ROWS = 100`, `LAB_MAX_TOKENS = 8192`, `LAB_TIMEOUT_MS = 60_000`, `LAB_MAX_NAME_LEN = 120`, `LAB_BORDERLINE_BAND_RATIO = 0.1`.
  - Cập nhật `LAB_OCR_PROMPT`: đọc đủ mọi trang; nếu bảng có cột nhóm/hệ thống + mục kiểm tra thì ghép `"name": "<Hệ thống> · <Mục kiểm tra>"` (hoặc trả thêm `"system"`); không có đơn vị thì `"unit": ""`; bỏ qua các dòng lưu ý/miễn trừ ở đầu và cuối tài liệu.
  - **CẤM TUYỆT ĐỐI** xuất hiện 6 chuỗi cấm của `test/lab-service.test.js` trong `LAB_OCR_PROMPT` và `LAB_DEFAULT_NOTE`: `"chẩn đoán"`, `"bệnh"`, `"nghi ngờ"`, `"kết luận"`, `"điều trị"`, `"thuốc"`.
- Đồng bộ `MERGE_MAX_LAB_ITEMS = 100` (`lib/merge/constants.js`) và `WORD_MAX_LAB_ITEMS = 100` (`lib/word-export/constants.js`).
- `lib/labs/ai-lab-parser.js` (`< 175` dòng): nếu entry từ AI có `system` hoặc `category` khác rỗng và `name` chưa có tiền tố đó, ghép `"${system} · ${name}"` vào `name` rồi cắt `LAB_MAX_NAME_LEN`; output mỗi phần tử giữ đúng 4 key `{ name, value, unit, reference }`.
- `lib/labs/lab-service.js`: rút gọn chú thích/dòng trống từ 216 xuống `< 195` dòng, giữ nguyên hành vi và thứ tự của `attachComputedLabFlags`.

### 3.2 Hàm thuần `lib/labs/lab-priority.js` (`< 150` dòng)
- `analyzeLabItem(item)`: dùng `parseLabNumber`, `parseReferenceRange`, `normalizeUnit`, `classifyLabValue`:
  - Khoảng 2 cận `min..max` (`span = max - min > 0`):
    - `high` (`num > max`): `deviationPercent = Math.round(((num - max) / span) * 100)`.
    - `low` (`num < min`): `deviationPercent = Math.round(((min - num) / span) * 100)`.
    - `normal` (`min <= num <= max`): `margin = Math.min(num - min, max - num)`; nếu `margin / span <= LAB_BORDERLINE_BAND_RATIO` -> `isBorderline = true`, `borderlineSide = (max - num <= num - min) ? "high" : "low"`, `borderlineScore = 1 - (margin / span) / LAB_BORDERLINE_BAND_RATIO`.
  - Khoảng 1 cận (`bound > 0`): ngoài khoảng -> `deviationPercent = Math.round((Math.abs(num - bound) / bound) * 100)`; trong khoảng -> sát biên khi `Math.abs(bound - num) / bound <= LAB_BORDERLINE_BAND_RATIO`.
- `partitionAndSortLabItems(items)`:
  - `priorityItems` (hiển thị ngay): (1) nhóm `high`/`low` xếp theo `deviationPercent` giảm dần (bằng nhau giữ thứ tự gốc) -> (2) nhóm `normal` nhưng `isBorderline === true` xếp theo `borderlineScore` giảm dần -> (3) nhóm `unknown` ở cuối để bác sĩ đối chiếu phiếu gốc.
  - `normalItems` (mặc định ẩn): các chỉ số `normal` ổn định (`!isBorderline`).
  - `counts`: `{ total, abnormalCount, highCount, lowCount, borderlineCount, normalHiddenCount, totalNormalCount, unknownCount }`.

### 3.3 Giao diện `components/doctor/lab-source.js` & `lab-results-panel.js` (`< 165` dòng/file, chuẩn `360px`)
- Tách phần bảng/danh sách kết quả sang `components/doctor/lab-results-panel.js`, truyền `key={caseId}` để tự reset trạng thái ẩn bình thường khi đổi ca.
- Thanh tóm tắt hiển thị số lượng (ví dụ `61 chỉ số: 23 Cao · 38 Thấp · 0 Bình thường`).
- Khi `normalItems.length > 0`: mặc định ẩn `normalItems`, hiện nút bấm rõ ràng `"Hiển thị N chỉ số bình thường"` (bấm lại đổi thành `"Ẩn N chỉ số bình thường"`).
- Khi `normalItems.length === 0` (như Thẻ máy 61 chỉ số đều lệch): hiện ghi chú rõ `"0 chỉ số bình thường — đang hiển thị toàn bộ N chỉ số cần chú ý"`.
- Mỗi dòng bất thường hiện kèm `% lệch` (ví dụ `Cao · lệch 156%`), dòng sát biên hiện nhãn `Sát cận trên` / `Sát cận dưới`; nếu `name` có `"Hệ thống · Mục"` thì hiển thị `"Hệ thống"` thành nhãn nhỏ phía trên để màn `360px` không tràn ngang.

## 4. Kiểm thử & Tiêu chí nghiệm thu
1. Thêm `test/lab-priority.test.js` kiểm tra `% mức lệch` (2 cận, 1 cận, không đơn vị, số thập phân dấu phẩy, 61 chỉ số `0` bình thường, xếp giảm dần, sát biên 10%) và cập nhật test trần `LAB_MAX_ROWS` trong `test/lab-ai-parser-and-file.test.js`.
2. Toàn bộ test cũ (`lab-*.test.js`, `e2e-flow-audit.test.js`...) xanh 100%; `npm run lint`, `npm test`, `npm run build` đạt.
3. Mọi file mới hoặc sửa `< 200` dòng, không `console.*`, không lộ PII, hiển thị gọn ở `360px`.
