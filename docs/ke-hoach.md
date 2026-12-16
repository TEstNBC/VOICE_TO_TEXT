# Kế hoạch T4: Đọc chữ viết tay /api/doc-chu, 3 nhà cung cấp, kiểm tra file & Demo mode (đã duyệt 16/12/2026)

## Ràng buộc bắt buộc
- **LƯU Ý BẮT BUỘC KHI CHẠY QUA CLI (`-p`)**: Tự đọc các file dự án cần thiết (`AGENTS.md`, `lib/soniox/key-service.js`, `lib/cases.js`, `lib/permissions.js`, `lib/sample-cases.js`, `components/doctor/doctor-workspace.js`, `components/doctor/handwriting-source.js`, `.env.example`) và tạo/sửa file **trực tiếp**. **TUYỆT ĐỐI KHÔNG gọi `invoke_subagent` hay `run_workflow`**, KHÔNG đọc `.env`, KHÔNG chạy lệnh terminal.
- JavaScript thuần (không TypeScript). KHÔNG cài thêm bất kỳ thư viện `npm` nào (dùng `fetch`, `FormData`, `Blob`, `Uint8Array`, `Buffer` có sẵn của Node.js & trình duyệt). Không tạo `tailwind.config.js`. Chỉ dùng token màu trong `@theme` của `app/globals.css`.
- Đóng gói gọn theo từng thư mục trách nhiệm đơn nhất; mỗi file dưới ~200 dòng; có chú thích tiếng Việt vừa đủ ở đầu file (1–3 dòng nêu vai trò + props/tham số) và đầu mỗi hàm (1 dòng). Trong `lib/ocr/**` dùng import tương đối có đuôi `.js` (ví dụ `../cases.js`) để `node --test` chạy trực tiếp ESM giống `lib/soniox/**`.
- Bảo mật bắt buộc:
  - Các khóa `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `FPT_AI_API_KEY` chỉ nằm ở server (`.env`), không có `NEXT_PUBLIC_`, không đưa lên URL query string (đặc biệt Gemini phải dùng header `x-goog-api-key`), không lộ trong thông báo lỗi hay log.
  - Không lưu file ảnh xuống đĩa (`fs.writeFile`), không lưu vào DB, không `console.log`/`console.error` nội dung ảnh, văn bản khám hay API key.
  - Mọi yêu cầu `POST /api/doc-chu` đều phải kiểm tra CSRF (`Origin` / `Sec-Fetch-Site`), bắt buộc đăng nhập vai `"doctor"`, bắt buộc có `caseId` hợp lệ đi qua `getCaseForUser(user, caseId)` (`canViewCase`), và bắt buộc kiểm tra loại file + dung lượng + **magic bytes** ngay cả khi `DEMO_MODE=true`.

## Cấu trúc thư mục đóng gói & Chi tiết triển khai

### 1. `lib/ocr/constants.js` (tạo mới)
- `OCR_MAX_FILE_BYTES = 5 * 1024 * 1024` (`5 MB`)
- `OCR_MAX_CONTENT_LENGTH_BYTES = 6 * 1024 * 1024` (`6 MB` tính cả khung multipart)
- `OCR_TIMEOUT_MS = 25000`
- `OCR_ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"]`
- `OCR_PROVIDERS = ["claude", "gemini", "fpt"]`
- `DEFAULT_ANTHROPIC_OCR_MODEL = "claude-sonnet-4-20250514"`
- `DEFAULT_GEMINI_OCR_MODEL = "gemini-2.5-flash"`
- `DEFAULT_FPT_OCR_URL = "https://api.fpt.ai/vision/idr/vnm/"`
- `HANDWRITING_OCR_PROMPT`: hướng dẫn AI bằng tiếng Việt rõ ràng:
  1. Chỉ chép nguyên văn chữ viết tay tiếng Việt/Anh và các con số (huyết áp, mạch, nhiệt độ, cân nặng, liều lượng) có trong ảnh.
  2. Chữ nào mờ hoặc không đọc chắc chắn **bắt buộc ghi `[không rõ]`**, tuyệt đối không đoán chữ.
  3. Tuyệt đối không tự suy diễn chẩn đoán bệnh, không tự đề xuất hay kê thêm thuốc.
  4. Nếu trong ảnh vô tình có họ tên riêng, số điện thoại hoặc địa chỉ bệnh nhân thì thay bằng `[đã ẩn thông tin định danh]`.

### 2. `lib/ocr/file-validator.js` (tạo mới — thuần JS, dùng được ở cả client & server)
- `validateHandwritingFileMeta({ size, type })`:
  - Kiểm tra `typeof size === "number" && Number.isFinite(size)` và `size > 0` (file rỗng trả `{ ok: false, status: 400, error: "Tệp ảnh đang rỗng." }`).
  - Nếu `size > OCR_MAX_FILE_BYTES` → `{ ok: false, status: 400, error: "Dung lượng ảnh vượt quá giới hạn 5MB." }`.
  - Chuẩn hóa `mime = String(type ?? "").toLowerCase().trim()`. Nếu `!OCR_ALLOWED_MIME_TYPES.includes(mime)` → `{ ok: false, status: 400, error: "Định dạng tệp không được hỗ trợ. Chỉ chấp nhận ảnh JPG, PNG hoặc WebP." }`.
  - Hợp lệ → `{ ok: true, mime }`.
- `detectImageMimeFromMagicBytes(bytes)` (`bytes` là `Uint8Array`):
  - JPEG: dài >= 3 và `bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff` → `"image/jpeg"`.
  - PNG: dài >= 8 và khớp `89 50 4E 47 0D 0A 1A 0A` → `"image/png"`.
  - WebP: dài >= 12 và byte `0..3` là `"RIFF"` (`0x52, 0x49, 0x46, 0x46`) và byte `8..11` là `"WEBP"` (`0x57, 0x45, 0x42, 0x50`) → `"image/webp"`.
  - Ngược lại → `null`.
- `validateHandwritingImage({ bytes, declaredMime })`:
  - Chuyển `bytes` sang `Uint8Array`; gọi `validateHandwritingFileMeta({ size: u8.byteLength, type: declaredMime })`; nếu `!meta.ok` trả nguyên lỗi.
  - Gọi `actualMime = detectImageMimeFromMagicBytes(u8)`. Nếu `!actualMime` hoặc `actualMime !== meta.mime` → trả `{ ok: false, status: 400, error: "Nội dung nhị phân của tệp không phải ảnh hợp lệ hoặc không khớp định dạng khai báo." }`.
  - Hợp lệ → `{ ok: true, mime: actualMime, size: u8.byteLength }`.

### 3. `lib/ocr/providers/claude.js`, `gemini.js`, `fpt.js`, `index.js` (tạo mới)
- Mỗi adapter xuất hàm `async function recognizeWith<Name>({ bytes, mimeType, env = process.env, fetchImpl = fetch })`:
  - Kiểm tra khóa API tương ứng trong `env` (`ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `FPT_AI_API_KEY`): nếu trống → trả `{ ok: false, status: 503, error: "Chưa cấu hình khóa dịch vụ đọc chữ viết tay trên máy chủ." }` (không lộ tên biến `.env`).
  - **`claude.js`**:
    - `POST https://api.anthropic.com/v1/messages` với headers `x-api-key: apiKey`, `anthropic-version: "2023-06-01"`, `content-type: "application/json"`, `signal: AbortSignal.timeout(OCR_TIMEOUT_MS)`.
    - Body: `{ model: env.ANTHROPIC_OCR_MODEL?.trim() || DEFAULT_ANTHROPIC_OCR_MODEL, max_tokens: 1024, messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: mimeType, data: Buffer.from(bytes).toString("base64") } }, { type: "text", text: HANDWRITING_OCR_PROMPT }] }] }`.
    - Đọc các khối `content` có `type === "text"`, ghép thành `text.trim()`.
  - **`gemini.js`**:
    - Model: `env.GEMINI_OCR_MODEL?.trim() || DEFAULT_GEMINI_OCR_MODEL`.
    - URL: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent` (**tuyệt đối không có `?key=` trên URL**).
    - Headers: `x-goog-api-key: apiKey`, `content-type: "application/json"`, `signal: AbortSignal.timeout(OCR_TIMEOUT_MS)`.
    - Body: `{ contents: [{ parts: [{ inline_data: { mime_type: mimeType, data: Buffer.from(bytes).toString("base64") } }, { text: HANDWRITING_OCR_PROMPT }] }] }`.
    - Ghép `candidates?.[0]?.content?.parts` thành `text.trim()`.
  - **`fpt.js`**:
    - URL: `env.FPT_AI_OCR_URL?.trim() || DEFAULT_FPT_OCR_URL` (chỉ cho phép giao thức `https:` để tránh SSRF nếu cấu hình nhầm).
    - Tạo `form = new FormData()`, `form.append("image", new Blob([bytes], { type: mimeType }), "handwriting-note")`.
    - Headers: `{ "api-key": apiKey }`, `signal: AbortSignal.timeout(OCR_TIMEOUT_MS)`.
    - Đọc JSON: nếu `errorCode` khác `0` (khi có `errorCode`) hoặc `!response.ok` thì báo lỗi `502`. Trích xuất văn bản linh hoạt từ `data` (hỗ trợ trường `text` / `content` hoặc ghép các trường chuỗi không phải trường định danh `name`/`id`/`address`/`phone`, đồng thời che chuỗi số điện thoại 10–11 số bằng `[đã ẩn thông tin định danh]`).
  - Mọi lỗi HTTP upstream / timeout / JSON rỗng đều bắt gọn trong `try/catch` và trả `{ ok: false, status: 502, error: "Dịch vụ đọc chữ viết tay tạm thời không phản hồi hợp lệ." }` (**tuyệt đối không đính kèm key gốc hay body lỗi thô của nhà cung cấp**).
- **`lib/ocr/providers/index.js`**:
  - `resolveOcrProvider(env = process.env)`: đọc `raw = String(env.OCR_PROVIDER ?? "claude").trim().toLowerCase() || "claude"`. Nếu không thuộc `["claude", "gemini", "fpt"]` → `{ ok: false, status: 503, error: "Cấu hình nhà cung cấp đọc chữ viết tay không hợp lệ." }`. Nếu hợp lệ → `{ ok: true, providerName: raw, adapter }`.

### 4. `lib/ocr/ocr-service.js` & `app/api/doc-chu/route.js` (tạo mới)
- `validateOcrMultipartRequest(request)`:
  - Chặn CSRF y hệt chuẩn T3: `sec-fetch-site === "cross-site"` → `403`; nếu có header `origin` mà `new URL(origin).host` khác host đích (`x-forwarded-host` đầu tiên / `host` / `new URL(request.url).host`) hoặc `origin` sai cú pháp → `403`.
  - Kiểm tra `content-type` phải chứa `"multipart/form-data"` (`400` nếu thiếu/sai).
  - Nếu có header `content-length` và `Number(contentLength) > OCR_MAX_CONTENT_LENGTH_BYTES` → trả ngay `400 { error: "Dung lượng tải lên vượt quá giới hạn cho phép (tối đa 5MB)." }`.
  - Parse `formData = await request.formData()`, trích `caseId = formData.get("caseId")` và `file = formData.get("image")`.
- `recognizeHandwriting({ user, caseId, file, env = process.env, fetchImpl = fetch })`:
  1. Chưa đăng nhập (`!user || typeof user.id !== "string" || !user.id.trim()`) → `401`.
  2. `if (user.role !== "doctor")` → `403 { error: "Tài khoản này không có quyền sử dụng chức năng đọc chữ viết tay." }`.
  3. `if (typeof caseId !== "string" || !caseId.trim())` → `400 { error: "Mã ca khám không hợp lệ." }`.
  4. Kiểm quyền qua `caseCheck = getCaseForUser(user, caseId.trim())` (`canViewCase`): nếu `caseCheck.status !== 200` trả nguyên `403` / `404`.
  5. Kiểm tra `providerCheck = resolveOcrProvider(env)`: nếu `!providerCheck.ok` trả `503`.
  6. Kiểm tra `file` hợp lệ (có `arrayBuffer` function, kiểm tra trước `file.size` qua `validateHandwritingFileMeta` để không cấp phát RAM cho file > 5MB, sau đó đọc `bytes = new Uint8Array(await file.arrayBuffer())` và gọi `validateHandwritingImage({ bytes, declaredMime: file.type })`): nếu `!imgCheck.ok` trả `400` (**chạy bắt buộc trước cả `DEMO_MODE`**).
  7. Nếu `String(env.DEMO_MODE ?? "").toLowerCase() === "true"`:
     - Trả `200 { mode: "demo", provider: providerCheck.providerName, text: caseCheck.body.case?.sampleSources?.handwriting ?? "", durationMs: 0 }` (không gọi mạng ngoài).
  8. Nếu Live: đo `startMs = Date.now()`, gọi `providerCheck.adapter({ bytes, mimeType: imgCheck.mime, env, fetchImpl })`; nếu `!res.ok` trả `{ status: res.status, body: { error: res.error } }`; nếu thành công trả `200 { mode: "live", provider: providerCheck.providerName, text: res.text, durationMs: Date.now() - startMs }`.
- `app/api/doc-chu/route.js`:
  - `POST(request)` gọi `validateOcrMultipartRequest`, `getSessionUser(request.headers)`, `recognizeHandwriting`, và luôn trả kèm `"Cache-Control": "no-store"`.

### 5. `hooks/use-handwriting-ocr.js` & Giao diện `components/doctor/` & `.env.example`
- `hooks/use-handwriting-ocr.js` (`"use client"`):
  - Giữ map `filesByCaseIdRef` (`Map` lưu object `File` trên RAM trình duyệt theo từng `caseId`, xóa sạch entry khi chọn file mới hoặc unmount; không lưu base64 vào state).
  - Khi bác sĩ chọn file: kiểm tra nhanh bằng `validateHandwritingFileMeta({ size: file.size, type: file.type })`. Nếu sai loại hoặc `> 5MB` hoặc rỗng → báo lỗi tiếng Việt ngay trên khối 02, không nhận file sai.
  - Khi bấm `"✦ Đọc chữ trong ảnh"`: nếu ca hiện tại chưa chọn file ảnh → báo lỗi nhắc chọn ảnh trước. Nếu đã có file → hủy request cũ (nếu có), gắn `targetCaseId` + `requestIdRef` + `AbortController`, gửi `FormData` (`caseId`, `image`) lên `POST /api/doc-chu`.
  - Khi đổi `caseId` hoặc unmount: `abort()` ngay request đang bay, reset `isReading = false`, `errorMessage = ""`, `ocrMeta = null` để không ghi nhầm kết quả ca A sang ca B.
- `components/doctor/handwriting-source.js`:
  - `<input type="file" accept="image/jpeg,image/png,image/webp">` (vẫn reset `event.target.value = ""` sau khi đọc `file` để chọn lại cùng file được).
  - Hiển thị badge nhỏ khi đã đọc xong (`"Chế độ Demo · claude"` hoặc `"Live · gemini"`...), trạng thái nút `"Đang đọc chữ..."` (`disabled` khi `isReading`), khóa nút `"Điền mẫu"` lúc đang đọc, và hộp báo lỗi `role="alert"` gọn đẹp không tràn ngang ở màn hình rộng `360px`.
- `components/doctor/doctor-workspace.js`:
  - Tích hợp `useHandwritingOcr` cho khối 02 thay thế hàm mock cũ (giữ file gọn gàng ~220–245 dòng, không đụng khối 03 xét nghiệm dành cho T5).
- `.env.example`:
  - Bổ sung chú thích + 3 biến tùy chọn dưới nhóm đọc chữ viết tay:
    `ANTHROPIC_OCR_MODEL=`
    `GEMINI_OCR_MODEL=gemini-2.5-flash`
    `FPT_AI_OCR_URL=https://api.fpt.ai/vision/idr/vnm/`

### 6. Kiểm thử tự động (tạo mới)
- `test/ocr-file-validator.test.js`: >= 8 test kiểm tra magic bytes thật cho JPEG, PNG, WebP hợp lệ; từ chối file rỗng `0 byte`, file `> 5MB`, MIME lạ (`application/pdf`, `image/svg+xml`), và **từ chối file giả đuôi** (nội dung chữ/HTML/PDF/EXE nhưng gắn `declaredMime: "image/jpeg"` hoặc PNG gắn `declaredMime: "image/webp"`).
- `test/ocr-service.test.js`: >= 12 test kiểm tra:
  - Chặn CSRF `cross-site` (`403`), sai `Origin` (`403`), sai `Content-Type` (`400`).
  - Chưa đăng nhập (`401`), `admin` (`403`), thiếu `caseId` (`400`), `bacsi1` gửi `CA-004` của `bacsi2` (`403` qua `canViewCase`), ca không tồn tại (`404`).
  - File giả magic bytes hoặc quá 5MB bị từ chối `400` **ngay cả khi `DEMO_MODE=true`**.
  - `DEMO_MODE=true` với ảnh PNG hợp lệ trả `200` kèm văn bản mẫu và không gọi `fetchImpl`.
  - `DEMO_MODE=false`: đổi `OCR_PROVIDER` lần lượt sang `claude`, `gemini`, `fpt` với mock `fetchImpl` xác nhận gọi đúng endpoint, đúng headers (`x-api-key`, `x-goog-api-key` không có key trên URL, `api-key`), trả đúng văn bản; đặt `OCR_PROVIDER=unknown` trả `503`; thiếu key trả `503`; upstream lỗi `500` trả `502` không lộ key gốc.

## Tiêu chí nghiệm thu
1. Đổi `OCR_PROVIDER` giữa `claude`, `gemini`, `fpt` bằng `.env` gọi đúng adapter; `OCR_PROVIDER` sai trả `503`.
2. Adapter Gemini gửi key qua header `x-goog-api-key`, tuyệt đối không gắn key lên URL.
3. File rỗng, file `> 5MB`, sai MIME hoặc giả mạo magic bytes (ví dụ `.txt`/`.svg`/`.pdf` đổi tên thành `.jpg`) đều bị từ chối `400` ở cả Demo lẫn Live.
4. `POST /api/doc-chu` chặn `401` (chưa đăng nhập), `403` (`admin`, hoặc `bacsi1` gửi `CA-004` của `bacsi2` qua `canViewCase`, hoặc CSRF `cross-site`/sai `Origin`), luôn có `Cache-Control: no-store`.
5. `DEMO_MODE=true` với ảnh thật hợp lệ trả `200` văn bản mẫu của đúng ca, không gọi mạng ra ngoài.
6. Không lộ API key ở client bundle hay thông báo lỗi; không lưu ảnh xuống đĩa/DB; không `console.log` ảnh, văn bản khám hay key.
7. Đổi ca khám lúc đang đọc chữ tự hủy request cũ và không ghi đè sang ca mới; khối `02 · Ghi chú viết tay` gọn đẹp ở `360px` không thanh cuộn ngang.
8. `npm run lint`, `npm test` (tất cả suite cũ + mới), `npm run build` đều PASS; không cài thêm thư viện `npm`.

## Lỗi cần sửa
(đã xử lý xong toàn bộ vòng sửa 1; lint, 82/82 test, build và cả 2 vòng soát chéo đều ĐẠT / NHẬN)
