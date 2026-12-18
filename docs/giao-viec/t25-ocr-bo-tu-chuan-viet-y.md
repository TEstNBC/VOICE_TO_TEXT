# Giao việc T25: đọc chữ viết tay phiếu "Bộ tứ chuẩn KCB Việt Y" & rà soát chữ chưa chắc

Đọc `AGENTS.md` trước (tiếng Việt, một việc nhỏ, dữ liệu giả, không thêm thư viện, mọi file `< 200` dòng, không push `main`, không tự merge).

## 1. Vấn đề
Phiếu viết tay thực tế của bác sĩ Phòng khám Việt Y là phiếu 2 trang **"BỘ TỨ CHUẨN KCB VIỆT Y"** (Chuẩn I huyết áp 2 tay + mốc tuổi khoanh đỏ, Chuẩn II Glucose/pH, Chuẩn III bảng nhiệt 3 vùng, Chuẩn IV bảng PI 8 kinh × 5 cột, Trang 2 định danh mạch + ký hiệu biểu đồ mạch + tóm lược bệnh chứng + ưu tiên cắt nguy cơ). Prompt OCR hiện tại chưa bắt buộc ghi `(trống)` cho ô bỏ trống nên dễ dồn cột bảng PI, chưa chuẩn hóa thẻ `[chữ đọc tạm?]` / `[không rõ]` kèm vị trí cho Phụ lục A, Gemini chưa trả cờ `truncated`, và UI chưa hỗ trợ bác sĩ nhảy nhanh tới các chỗ chữ chưa chắc.

## 2. Phạm vi
- **Làm:** Tách & nâng cấp `lib/ocr/ocr-prompt.js` cho phiếu 2 trang Bộ tứ chuẩn Việt Y; bật `maxTokens = OCR_MAX_TOKENS` và cờ `truncated` cho adapter Gemini; thêm hàm thuần `lib/ocr/uncertain-markers.js` bóc tách các thẻ `[... ?]` / `[không rõ]` kèm ngữ cảnh vị trí; thêm thanh gợi ý `components/doctor/handwriting-review-hint.js` dưới `<textarea>` để bác sĩ bấm nhảy con trỏ tới sửa nhanh trước khi lưu/gộp.
- **KHÔNG làm:** Không lưu ảnh/PDF gốc hay tên tệp xuống đĩa/DB; không phá vỡ 5 regex kiểm tra prompt trong `test/ocr-claude-provider.test.js` và format `joinOcrTexts` trong `test/ocr-nhieu-tep-pdf.test.js`; không chạm `hooks/use-handwriting-ocr.js` (đang 195 dòng).

## 3. Thiết kế đã chốt
1. `lib/ocr/ocr-prompt.js` (`< 80` dòng, re-export `HANDWRITING_OCR_PROMPT` qua `lib/ocr/constants.js`):
   - Giữ đủ 5 cụm bắt buộc của test cũ: `TOÀN BỘ`, `(viết tay)`, `[không rõ`, `không tự suy diễn chẩn đoán`, `[đã ẩn thông tin định danh]`.
   - Bổ sung quy tắc cho PDF nhiều trang (`--- TRANG 1 ---`, `--- TRANG 2 ---`), bắt buộc ghi `(trống)` cho ô/mục không điền (nhất là `pH nước tiểu/nước bọt` và bảng PI 8 hàng × 5 cột `PI.T< | PI.P< | PR(T) | PR(P) | Sóng không đều`), tách rõ số đo viết tay với số in sẵn được khoanh/vạch (`126±5 = 121–131`), giữ dấu `?`/`??` gốc bác sĩ viết trên giấy, đọc ký hiệu dưới biểu đồ bộ mạch Trái/Phải (`Q?`, `QT`, `đoản`), và đánh dấu chữ khó đọc theo chuẩn `[<chữ đọc tạm>?]` hoặc `[không rõ]`.
2. `lib/ocr/providers/gemini.js` (`< 125` dòng): truyền mặc định `maxTokens = OCR_MAX_TOKENS` (`8192`) và trả `truncated: finishReason === "MAX_TOKENS"`.
3. `lib/ocr/uncertain-markers.js` (`< 75` dòng): hàm thuần `extractUncertainOcrItems(text)` trả danh sách `{ marker, index, contextLabel }` (bỏ qua `[đã ẩn thông tin định danh]` và `[Nguồn: ...]`).
4. `components/doctor/handwriting-review-hint.js` (`< 80` dòng) + tích hợp gọn vào `components/doctor/handwriting-source.js` (`< 190` dòng): hiện bộ đếm `${text.length}/12.000` ký tự và các chip `[... ?]` / `[không rõ]`; bấm chip tự focus & bôi đen đúng vị trí trong `<textarea>` cho bác sĩ sửa ngay.

## 4. Kiểm thử & Tiêu chí nghiệm thu
1. Thêm `test/ocr-bo-tu-chuan.test.js` (`< 160` dòng) kiểm tra quy tắc prompt Bộ tứ chuẩn, cờ `truncated` của Gemini và `extractUncertainOcrItems`.
2. Toàn bộ test OCR cũ, `npm run lint`, `npm test`, `npm run build` đều PASS 100%; mọi file mới/sửa `< 200` dòng; hiển thị gọn ở `360px`.
