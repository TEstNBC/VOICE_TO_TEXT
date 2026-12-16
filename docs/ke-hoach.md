# Kế hoạch T5: Phiếu xét nghiệm — đọc ảnh/PDF, hàm so khoảng tham chiếu thuần JS, đánh dấu cao/thấp (đã duyệt 16/12/2026)

## Quyết định đã chốt của người dùng
1. **Chuyển nhà cung cấp khi đọc phiếu xét nghiệm**:
   - Thêm biến tùy chọn `LAB_PROVIDER` (`claude` | `gemini`) trong `.env.example`.
   - Khi `LAB_PROVIDER` để trống: lấy theo `OCR_PROVIDER`; nếu `OCR_PROVIDER=claude` → dùng `claude`; nếu `OCR_PROVIDER=gemini` → dùng `gemini`; **nếu `OCR_PROVIDER=fpt` → tự động chuyển sang `claude`** để đọc phiếu xét nghiệm (vì FPT không đọc bảng/PDF); nếu `OCR_PROVIDER` là giá trị rác không hợp lệ → trả `503`.
   - Khi `LAB_PROVIDER` được đặt rõ: chỉ chấp nhận `claude` hoặc `gemini`; nếu đặt giá trị khác (kể cả `fpt` hoặc chuỗi lạ) → trả `503`.
2. **Quy tắc biên thống nhất ("bằng cận là bình thường")**:
   - Với mọi dạng khoảng tham chiếu (`a–b`, `<b`, `≤b`, `<=b`, `>a`, `≥a`, `>=a`), khi giá trị đo **đúng bằng cận** (ví dụ `5,0` với `<5,0` hoặc `≤5,0`; `1,0` với `>1,0` hoặc `≥1,0`; `4,0` hoặc `10,0` với `4,0–10,0`) thì kết quả đều là **`"normal"`**.

## Ràng buộc bắt buộc
- **LƯU Ý BẮT BUỘC KHI CHẠY QUA CLI (`-p`)**: Tự đọc các file dự án cần thiết (`AGENTS.md`, `lib/ocr/**`, `lib/draft-merger.js`, `lib/doctor-workspace-helpers.js`, `lib/sample-cases.js`, `hooks/use-handwriting-ocr.js`, `components/doctor/lab-source.js`, `components/doctor/doctor-workspace.js`, `.env.example`, `test/draft-and-samples.test.js`, `test/doctor-workspace-helpers.test.js`) và tạo/sửa file **trực tiếp**. **TUYỆT ĐỐI KHÔNG gọi `invoke_subagent` hay `run_workflow`**, KHÔNG đọc `.env`, KHÔNG chạy lệnh terminal.
- JavaScript thuần (không TypeScript). KHÔNG cài thêm bất kỳ thư viện `npm` nào (không `pdf-parse`, không `pdfjs`). Không tạo `tailwind.config.js`. Chỉ dùng token màu trong `@theme` của `app/globals.css`.
- Đóng gói gọn theo từng thư mục trách nhiệm đơn nhất; các file mới dưới ~200 dòng; có chú thích tiếng Việt vừa đủ ở đầu file và đầu mỗi hàm. Trong `lib/**` dùng import tương đối có đuôi `.js` để `node --test` chạy trực tiếp ESM.
- **Tuyệt đối không sinh chữ chẩn đoán**: Trong toàn bộ output, nhãn cờ, ghi chú mặc định trên UI (`labNote`), `draft-merger.js` và các thông báo do hệ thống sinh ra ở luồng xét nghiệm **không được chứa** các từ: `"chẩn đoán"`, `"bệnh"`, `"nghi ngờ"`, `"kết luận"`, `"điều trị"`, `"thuốc"` (câu ghi chú trên UI khối 03 đổi thành: `"Chỉ dùng để đối chiếu nhanh với phiếu gốc; bác sĩ tự đánh giá chuyên môn."`).

## Cấu trúc thư mục đóng gói & Chi tiết triển khai

### 1. Tái sử dụng mở rộng sạch từ `lib/ocr/` (giữ tương thích 100% với toàn bộ test T4)
- **`lib/ocr/request-validator.js`**:
  - Mở rộng tham số thứ 2 của `readBoundedMultipartFormData(request, maxBytesOrOptions = OCR_MAX_CONTENT_LENGTH_BYTES)`: nếu truyền số thì hiểu là `maxBytes` và `fileField = "image"` (giữ 100% tương thích test T4); nếu truyền object `{ maxBytes = OCR_MAX_CONTENT_LENGTH_BYTES, fileField = "image" }` thì đọc `file: formData.get(fileField)`.
- **`lib/ocr/file-validator.js`**:
  - Xuất thêm `toUint8Array(bytes)` (hoặc helper tương đương đang có) để `lib/labs/lab-file-validator.js` tái sử dụng mà không chép lại. **Giữ nguyên** `OCR_ALLOWED_MIME_TYPES` chỉ gồm 3 định dạng ảnh (`jpeg`, `png`, `webp`) để `/api/doc-chu` vẫn từ chối PDF!
- **`lib/ocr/ocr-service.js`**:
  - Mở rộng `checkOcrDoctorAuth(user, featureLabel = "đọc chữ viết tay")` để dùng chung cho cả đọc chữ viết tay và đọc phiếu xét nghiệm.
- **`lib/ocr/providers/claude.js`** & **`lib/ocr/providers/gemini.js`**:
  - Thêm các tham số tùy chọn giữ nguyên mặc định của T4: `{ bytes, mimeType, env = process.env, fetchImpl = fetch, prompt = HANDWRITING_OCR_PROMPT, maxTokens = 1024, timeoutMs = OCR_TIMEOUT_MS, responseMimeType }`.
  - Ở `claude.js`: nếu `mimeType === "application/pdf"` thì khối nội dung file gửi sang Anthropic dùng `{ type: "document", source: { type: "base64", media_type: "application/pdf", data: base64Data } }`; nếu là ảnh vẫn dùng `{ type: "image", ... }`. Giữ `redirect: "error"`.
  - Ở `gemini.js`: `inline_data: { mime_type: mimeType, data: base64Data }` hỗ trợ cả ảnh và `application/pdf`; nếu có `responseMimeType` (ví dụ `"application/json"`) thì gửi thêm `generationConfig: { responseMimeType }`. Giữ header `x-goog-api-key` (không gắn key lên URL) và `redirect: "error"`.

### 2. Thư mục mới `lib/labs/` (nghiệp vụ thuần JS, đóng gói độc lập)
- **`lib/labs/constants.js`**:
  - `LAB_ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"]`
  - `LAB_MAX_ROWS = 50`, `LAB_TIMEOUT_MS = 45000`, `LAB_MAX_TOKENS = 4096`
  - Giới hạn cắt chuỗi an toàn: `LAB_MAX_NAME_LEN = 80`, `LAB_MAX_VALUE_LEN = 24`, `LAB_MAX_UNIT_LEN = 24`, `LAB_MAX_REF_LEN = 48`
  - `LAB_DEFAULT_NOTE = "Chỉ dùng để đối chiếu nhanh với phiếu gốc; bác sĩ tự đánh giá chuyên môn."`
  - `LAB_OCR_PROMPT`: yêu cầu AI chỉ trích xuất bảng chỉ số xét nghiệm trong ảnh/PDF và trả về **DUY NHẤT một mảng JSON** các phần tử `{"name": "...", "value": "...", "unit": "...", "reference": "..."}` chép nguyên văn từ phiếu; ô mờ không đọc chắc chắn ghi `"[không rõ]"`; bỏ qua hoàn toàn họ tên, SĐT, địa chỉ, mã định danh cá nhân; không thêm bất kỳ trường nhận xét hay đánh dấu nào khác. (Viết câu lệnh rõ ràng mà tránh nhét các từ cấm không cần thiết).
- **`lib/labs/number-parser.js`**:
  - `parseLabNumber(raw)`:
    - Chỉ nhận `string` hoặc `number` hữu hạn (số âm trả `null` vì chỉ số xét nghiệm sinh hóa/huyết học thường quy không âm; nếu gặp chuỗi có dấu `<` hoặc `>` như `"<0,5"` thì trả `null` để cờ thành `"unknown"`, không đoán bừa).
    - Trim khoảng trắng; nếu chứa **cả** dấu `"."` và dấu `","` (ví dụ `"1.234,5"` hoặc `"1,234.5"`) hoặc có nhiều hơn 1 dấu phân cách thập phân → trả `null` (không đoán phân tách hàng nghìn).
    - Đổi `","` thành `"."`, kiểm tra khớp `/^\d+(?:\.\d+)?$/`, parse `Number`, nếu hữu hạn và `>= 0` thì trả số đó, ngược lại trả `null`.
- **`lib/labs/reference-range.js`**:
  - `normalizeUnit(rawUnit)`:
    - Nếu thiếu/không phải chuỗi → `""`.
    - Chuẩn hóa: đổi cả `µ` (`\u00b5`) và `μ` (`\u03bc`) thành `"u"`, bỏ toàn bộ khoảng trắng, `toLowerCase()` (ví dụ `"mmol / L"` === `"mmol/l"`, `"µmol/L"` === `"umol/l"` === `"μmol/L"`). **Tuyệt đối không tự quy đổi hệ đơn vị** (`"mg/dL"` khác `"mmol/L"`, `"g/L"` khác `"g/dL"`).
  - `parseReferenceRange(rawRef)`:
    - Nhận chuỗi khoảng tham chiếu, có thể kèm đơn vị ở đuôi (ví dụ `"3,9–6,4"`, `"3.9 - 6.4"`, `"3,9 — 6,4"`, `"3,9 ~ 6,4"`, `"3,9 đến 6,4"`, `"3,9–6,4 mmol/L"`, `"< 5,0"`, `"≤ 5"`, `"<= 5,0 mg/L"`, `"> 1,0"`, `"≥ 40"`, `">= 40 U/L"`).
    - Tách phần khoảng/toán tử ở đầu và phần đơn vị đuôi (nếu có; phần đơn vị đuôi không được bắt đầu bằng chữ số hay dấu toán tử để không nuốt nhầm chuỗi hỏng như `"10-4-2"`).
    - Dùng `parseLabNumber` cho các cận; nếu dạng khoảng `min..max` mà `min > max` → trả `null`.
    - Trả `{ min: number | null, max: number | null, unit: string }` (chuỗi `unit` gốc nếu có, hoặc `""`), hoặc `null` nếu không hợp lệ.
  - `classifyLabValue({ value, unit = "", reference = "", referenceUnit = "" } = {})`:
    - Không bao giờ throw với mọi đầu vào (kể cả `null`, `undefined`, object, số, mảng).
    - `num = parseLabNumber(value)`; `range = parseReferenceRange(reference)`; nếu `num === null || !range` → `"unknown"`.
    - Kiểm tra đơn vị:
      - `valUnit = normalizeUnit(unit)`
      - `refUnit = normalizeUnit(referenceUnit || range.unit)`
      - Nếu `refUnit` có mặt mà `!valUnit` (tham chiếu có đơn vị nhưng giá trị thiếu đơn vị) → `"unknown"`.
      - Nếu cả `valUnit` và `refUnit` đều có mặt mà `valUnit !== refUnit` (lệch đơn vị, ví dụ `mg/dL` vs `mmol/L`) → `"unknown"`.
      - (Nếu `refUnit` trống — như cột tham chiếu thường in chung đơn vị với cột kết quả — hoặc hai bên khớp nhau thì tiếp tục so sánh số).
    - So sánh theo quy tắc thống nhất **"bằng cận là `normal`"**:
      - Nếu `range.min !== null && num < range.min` → `"low"`.
      - Nếu `range.max !== null && num > range.max` → `"high"`.
      - Ngược lại → `"normal"`.
- **`lib/labs/lab-file-validator.js`**:
  - `detectPdfFromMagicBytes(bytes)`: kiểm tra `u8.byteLength >= 5` và 5 byte đầu là `%PDF-` (`0x25, 0x50, 0x44, 0x46, 0x2D`), đồng thời trong 1024 byte cuối cùng có chuỗi `"%%EOF"` → trả `"application/pdf"`, ngược lại `null`.
  - `validateLabFileMeta({ size, type })`: `0 < size <= OCR_MAX_FILE_BYTES` (`5 MB`), `type` thuộc `LAB_ALLOWED_MIME_TYPES` (`jpeg`, `png`, `webp`, `application/pdf`).
  - `validateLabFile({ bytes, declaredMime })`: kiểm tra meta + đối chiếu magic bytes thật (`detectImageMimeFromMagicBytes(u8) || detectPdfFromMagicBytes(u8)`) phải khớp đúng `declaredMime`, sai trả `{ ok: false, status: 400, error: "..." }`.
- **`lib/labs/ai-lab-parser.js`**:
  - `parseAiLabJson(rawText)`:
    - Gỡ rào Markdown ```` ```json ... ``` ```` nếu có, tìm cặp `[` đầu tiên và `]` cuối cùng, `JSON.parse` an toàn trong `try/catch` (không phải mảng → trả `[]`).
    - Lọc từng phần tử (chỉ lấy object phẳng, tối đa `LAB_MAX_ROWS = 50` dòng): chuẩn hóa `name`, `value`, `unit`, `reference` từ `string`/`number` sang chuỗi đã xóa ký tự điều khiển, `trim()` và cắt độ dài tối đa theo hằng số; bỏ dòng thiếu `name` hoặc thiếu `value`; **bỏ sạch mọi trường khác** do AI tự bịa thêm (`flag`, `comment`, `note`...).
- **`lib/labs/lab-service.js`**:
  - `resolveLabProvider(env = process.env)`:
    - Nếu `env.LAB_PROVIDER` có giá trị khác rỗng: chuẩn hóa chữ thường; chỉ nhận `"claude"` hoặc `"gemini"`, ngoài ra trả `{ ok: false, status: 503, error: "Cấu hình nhà cung cấp đọc phiếu xét nghiệm không hợp lệ." }`.
    - Nếu `env.LAB_PROVIDER` trống: đọc `ocr = String(env.OCR_PROVIDER ?? "claude").trim().toLowerCase() || "claude"`. Nếu `ocr === "claude"` → `"claude"`; nếu `ocr === "gemini"` → `"gemini"`; **nếu `ocr === "fpt"` → tự chuyển sang `"claude"`**; nếu `ocr` là chuỗi lạ khác → trả `503`.
  - `attachComputedLabFlags(rawItems)`: với mỗi phần tử `{ name, value, unit, reference }`, trả `{ name, value, unit, reference, flag: classifyLabValue({ value, unit, reference }) }` (tuyệt đối không lấy `flag` có sẵn).
  - `readLabSheet({ user, caseId, file, redactedConfirmed, env = process.env, fetchImpl = fetch })`:
    1. `checkOcrDoctorAuth(user, "đọc phiếu xét nghiệm")` (`401` / `403`).
    2. Kiểm tra `caseId` khác rỗng (`400`) + `getCaseForUser(user, caseId.trim())` (`canViewCase` → `403` / `404`).
    3. Kiểm tra `redactedConfirmed === "true"` (`400 "Vui lòng xác nhận phiếu đã được che họ tên và số điện thoại trước khi gửi."`).
    4. Kiểm tra `resolveLabProvider(env)` (`503` nếu cấu hình sai).
    5. Kiểm tra `file` (`validateLabFileMeta` trước khi `arrayBuffer()`, rồi `validateLabFile({ bytes, declaredMime: file.type })` → `400` ở cả Demo và Live!).
    6. Nếu `String(env.DEMO_MODE ?? "").toLowerCase() === "true"`:
       - Lấy `sampleLabs = caseCheck.body.case?.sampleSources?.labs ?? []`, chỉ rút 4 trường `{ name, value, unit, reference }` rồi chạy qua `attachComputedLabFlags` để cờ được tính thật bằng `classifyLabValue`, trả `200 { mode: "demo", provider: providerCheck.providerName, items, durationMs: 0 }`.
    7. Nếu Live: gọi `recognizeWithClaude` hoặc `recognizeWithGemini` (truyền `prompt: LAB_OCR_PROMPT`, `maxTokens: LAB_MAX_TOKENS`, `timeoutMs: LAB_TIMEOUT_MS`, và với Gemini truyền `responseMimeType: "application/json"`). Nếu lỗi upstream/thiếu key trả `503`/`502`. Parse bằng `parseAiLabJson(res.text)`: nếu ra mảng rỗng `0` dòng → trả `422 { error: "Không trích xuất được chỉ số xét nghiệm nào từ tệp đã chọn. Vui lòng kiểm tra lại ảnh hoặc PDF." }`. Nếu có dòng → chạy `attachComputedLabFlags` và trả `200 { mode: "live", provider: providerCheck.providerName, items, durationMs }`.

### 3. API Route, Hook & Giao diện
- **`app/api/doc-phieu-xn/route.js`** (tạo mới):
  - `POST(request)`: `validateOcrRequestHeaders(request)` → `getSessionUser(request.headers)` + `checkOcrDoctorAuth(user, "đọc phiếu xét nghiệm")` (**trước khi đọc body**) → `readBoundedMultipartFormData(request, { fileField: "file" })` → `readLabSheet(...)`, luôn gắn `"Cache-Control": "no-store"`.
- **`hooks/use-lab-ocr.js`** (tạo mới, `"use client"`, < 200 dòng):
  - Quản lý `File` trên RAM theo từng `caseId`, trạng thái checkbox xác nhận đã che tên/SĐT theo từng `caseId` (mặc định `false`, tự reset về `false` khi chọn tệp mới hoặc xóa phiếu), `isReadingRef` chặn bấm đúp, `AbortController` hủy request khi đổi ca/xóa phiếu/unmount, gửi `FormData` (`caseId`, `file`, `redactedConfirmed: "true"`) lên `POST /api/doc-phieu-xn`.
- **Sửa `lib/draft-merger.js` & `lib/doctor-workspace-helpers.js` & `lib/sample-cases.js`**:
  - `formatLabFlagLabel(flag)`: `"high"` → `"Cao"`, `"low"` → `"Thấp"`, `"normal"` → `"Bình thường"`, mọi giá trị khác (`"unknown"`, `undefined`, ...) → `"Không so được"`.
  - `getLabFlagBadgeClass(flag)`: `"high"` và `"low"` giữ màu cảnh báo (`border border-alert-line bg-alert-soft text-alert-ink`); `"normal"` giữ màu xanh (`bg-ok-soft text-ok-ink`); `"unknown"` và mặc định dùng màu xám trung tính (`border border-line bg-page text-muted`).
  - Rà soát `lib/sample-cases.js` và `components/doctor/lab-source.js` / `doctor-workspace.js` đảm bảo câu ghi chú xét nghiệm không chứa từ `"chẩn đoán"` (dùng `LAB_DEFAULT_NOTE`).
- **Sửa `components/doctor/lab-source.js` & `components/doctor/doctor-workspace.js` & `.env.example`**:
  - `lab-source.js`: `<label className="relative ...">` với `<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf">`, mô tả `"JPG, PNG, WebP hoặc PDF · tối đa 5MB · không lưu tệp trên máy chủ"`, ô checkbox **không tick sẵn** xác nhận đã che họ tên & SĐT, trạng thái nút `"Đang đọc phiếu..."` khi đang xử lý, badge `Chế độ Demo · claude` / `Live · gemini`, hộp báo lỗi `role="alert"`, key danh sách dùng `` `${item.name}-${index}` `` (vì phiếu thật có thể trùng tên chỉ số), gọn đẹp không tràn ngang ở `360px`.
  - `doctor-workspace.js`: thay hàm mock xét nghiệm cũ bằng `useLabOcr`, giữ tổng số dòng của file gọn gàng (không phình to).
  - `.env.example`: bổ sung biến tùy chọn `LAB_PROVIDER=` kèm chú thích tiếng Việt rõ (`# Đọc phiếu xét nghiệm: claude | gemini (bỏ trống sẽ lấy theo OCR_PROVIDER; nếu OCR_PROVIDER=fpt sẽ tự dùng claude)`).

### 4. Bộ kiểm thử tự động (cập nhật & tạo mới)
- Cập nhật `test/draft-and-samples.test.js` và `test/doctor-workspace-helpers.test.js` khớp nhãn `"Không so được"` và màu xám cho cờ `"unknown"`.
- Tạo mới:
  1. `test/lab-reference-range.test.js`: >= 18 test phủ `parseLabNumber`, `normalizeUnit`, `parseReferenceRange`, `classifyLabValue`:
     - Đúng bằng cận dưới/trên của `4,0–10,0`, `<5,0` (5,0 → `normal`, 5,1 → `high`), `≤5`, `>1,0` (1,0 → `normal`, 0,99 → `low`), `≥40`; dấu phẩy và dấu chấm; các ký hiệu gạch `-`, `–`, `—`, `~`, `đến`.
     - Đơn vị: `mmol/l` vs `mmol/L`, `µmol/L` vs `umol/L` vs `μmol/L` khớp; `mg/dL` vs `mmol/L` → `unknown`; tham chiếu có đơn vị nhưng giá trị thiếu đơn vị → `unknown`.
     - Dữ liệu mơ hồ/rác (`"1.234,5"`, `"-3"`, `"<0,5"`, `""`, `"abc"`, `null`, `undefined`, `{}`), khoảng ngược `"10–4"` → `unknown`, không bao giờ throw.
     - Kiểm chứng toàn bộ các chỉ số mẫu trong `SAMPLE_CASES` khi tính lại bằng `classifyLabValue` khớp 100% với cờ mẫu hiện có.
  2. `test/lab-ai-parser-and-file.test.js`: >= 12 test cho `parseAiLabJson` (gỡ ```json, JSON hỏng → `[]`, cắt tối đa 50 dòng, xóa sạch field `flag`/`diagnosis`/`comment` do AI gửi, cắt chuỗi quá dài) và `validateLabFile` (nhận JPEG/PNG/WebP/PDF thật có `%PDF-` + `%%EOF`, từ chối PDF thiếu `%%EOF`, từ chối PNG gắn MIME `application/pdf`, từ chối file `> 5MB`, và xác nhận `validateHandwritingImage` của T4 vẫn từ chối PDF!).
  3. `test/lab-service.test.js`: >= 14 test cho `resolveLabProvider` (bao gồm `OCR_PROVIDER=fpt` tự chuyển sang `claude`, `LAB_PROVIDER=gemini`, `LAB_PROVIDER=fpt` → `503`), `readLabSheet` (401, 403 admin, 403 ca bác sĩ khác qua `canViewCase`, 400 thiếu `redactedConfirmed`, 400 PDF giả ngay ở `DEMO_MODE=true`, 200 Demo tự tính cờ, 200 Live Claude gửi `type: "document"` cho PDF và `type: "image"` cho PNG, 200 Live Gemini, 422 khi AI trả mảng rỗng, 502 ẩn key, và quét xác nhận output hệ thống không chứa bất kỳ từ chẩn đoán nào).

## Tiêu chí nghiệm thu
1. Hàm `classifyLabValue` thuần JS phủ đầy đủ biên (bằng cận là `normal` cho cả `a–b`, `<`, `≤`, `>`, `≥`), dấu thập phân `,`/`.`, chuẩn hóa đơn vị (`mmol/l` = `mmol/L`, `µ` = `μ` = `u`, lệch đơn vị → `unknown`), đầu vào rác không throw.
2. Output của hệ thống xét nghiệm (JSON trả về, nhãn cờ, ghi chú UI khối 03, đoạn xét nghiệm trong bản nháp gộp) hoàn toàn không chứa chữ chẩn đoán (`chẩn đoán`, `bệnh`, `nghi ngờ`, `kết luận`, `điều trị`, `thuốc`).
3. Server tự tính `flag` bằng `classifyLabValue`, bỏ qua hoàn toàn mọi cờ/nhận xét từ AI.
4. Khi `OCR_PROVIDER=fpt` và `LAB_PROVIDER` để trống, hệ thống tự chuyển sang `claude` để đọc phiếu xét nghiệm; có thể chỉ định riêng qua `LAB_PROVIDER=claude|gemini`.
5. Chấp nhận ảnh (`JPG`, `PNG`, `WebP`) và `PDF` hợp lệ (`%PDF-` + `%%EOF`, `<= 5MB`), từ chối file giả magic bytes ở cả Demo lẫn Live; luồng viết tay `/api/doc-chu` vẫn từ chối PDF.
6. `POST /api/doc-phieu-xn` chặn CSRF, xác thực vai `doctor` trước khi đọc body, giới hạn stream `<= 6MB`, kiểm quyền `caseId` qua `canViewCase`, bắt buộc `redactedConfirmed === "true"`, gắn `Cache-Control: no-store`, không lưu file, không log dữ liệu khám/key.
7. Giao diện khối `03 · Phiếu xét nghiệm máu` có checkbox xác nhận che tên/SĐT (không tick sẵn), hiển thị đủ 4 mức cờ (`Cao`, `Thấp`, `Bình thường`, `Không so được` màu xám), hủy request khi đổi ca, hiển thị gọn ở `360px` không thanh cuộn ngang.
8. `npm run lint`, `npm test` (toàn bộ test T1–T4 + test T5 mới), `npm run build` đều PASS; không cài thêm thư viện `npm`.

## Lỗi cần sửa
(đã xử lý xong toàn bộ vòng sửa 1; lint, 130/130 test, build và cả 2 vòng soát chéo đều ĐẠT / NHẬN)
