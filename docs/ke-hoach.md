# Kế hoạch T6: Gộp thông tin hồ sơ /api/gop-ho-so — mỗi ý giữ nguồn, cấm chẩn đoán & kê thuốc (đã duyệt 16/12/2026)

## Ràng buộc bắt buộc
- **LƯU Ý BẮT BUỘC KHI CHẠY QUA CLI (`-p`)**: Tự đọc các file dự án cần thiết (`AGENTS.md`, `lib/draft-merger.js`, `lib/doctor-workspace-helpers.js`, `lib/cases.js`, `lib/ocr/ocr-service.js`, `lib/ocr/providers/shared.js`, `lib/ocr/providers/claude.js`, `lib/ocr/providers/gemini.js`, `lib/labs/lab-service.js`, `components/doctor/merge-panel.js`, `components/doctor/doctor-workspace.js`, `.env.example`, `test/draft-and-samples.test.js`) và tạo/sửa file **trực tiếp**. **TUYỆT ĐỐI KHÔNG gọi `invoke_subagent` hay `run_workflow`**, KHÔNG đọc `.env`, KHÔNG chạy lệnh terminal.
- JavaScript thuần (không TypeScript). KHÔNG cài thêm bất kỳ thư viện `npm` nào. Không tạo `tailwind.config.js`. Chỉ dùng token màu trong `@theme` của `app/globals.css`.
- Đóng gói gọn theo từng thư mục trách nhiệm đơn nhất; **mỗi file mới/sửa dưới ~200 dòng** (đồng thời tách `hooks/use-case-drafts.js` để rút `components/doctor/doctor-workspace.js` từ ~335 dòng xuống dưới ~200 dòng!); có chú thích tiếng Việt vừa đủ ở đầu file và đầu mỗi hàm. Trong `lib/**` dùng import tương đối có đuôi `.js` để `node --test` chạy trực tiếp ESM.
- Giữ nguyên `lib/draft-merger.js` (`formatLabFlagLabel`, `buildMergedDraft`) để toàn bộ bộ test T1–T5 hiện có tiếp tục xanh 100%.
- Bảo mật bắt buộc:
  - Các khóa `ANTHROPIC_API_KEY`, `GEMINI_API_KEY` chỉ nằm ở server (`.env`), không có `NEXT_PUBLIC_`, Gemini gửi khóa qua header `x-goog-api-key` (không gắn lên URL), cả 2 adapter đặt `redirect: "error"`.
  - Xác thực đăng nhập vai `"doctor"` **trước khi đọc `request.body`**; giới hạn cứng stream JSON `<= 128 KB` (`128 * 1024` bytes) kể cả khi gửi chunked không có `Content-Length`; kiểm quyền `caseId` qua `getCaseForUser(user, caseId)` (`canViewCase`); luôn trả `Cache-Control: no-store`.
  - Tuyệt đối không lưu nội dung ca khám xuống đĩa/DB, không `console.log`/`console.error` nội dung khám hay API key.

## Cấu trúc thư mục đóng gói & Chi tiết triển khai

### 1. Thư mục mới `lib/merge/` (nghiệp vụ thuần JS, đóng gói độc lập)
- **`lib/merge/constants.js`**:
  - `MERGE_MAX_BODY_BYTES = 128 * 1024` (`128 KB`), `MERGE_MAX_TEXT_FIELD_LEN = 12000`, `MERGE_MAX_LAB_ITEMS = 50`, `MERGE_TIMEOUT_MS = 30000`, `MERGE_MAX_TOKENS = 2048`.
  - 4 nhãn nguồn chuẩn: `MERGE_SOURCE_KEYS = { SPEECH: "ghi âm", HANDWRITING: "viết tay", LAB: "xét nghiệm", DOCTOR: "bác sĩ" }`, tập `ALLOWED_SOURCE_LABELS = ["ghi âm", "viết tay", "xét nghiệm", "bác sĩ"]`.
  - `MERGE_SYSTEM_PROMPT`: hướng dẫn AI bằng tiếng Việt nghiêm ngặt:
    1. Chỉ sắp xếp, tóm tắt khách quan các thông tin CÓ THẬT từ các nguồn được cung cấp bên dưới thành danh sách gạch đầu dòng `- ...` (mỗi ý trên 1 dòng đơn, có thể gom dưới tiêu đề mục ngắn không có dấu `-` như `DIỄN BIẾN & TRIỆU CHỨNG`, `GHI NHẬN THĂM KHÁM`).
    2. **BẮT BUỘC mỗi dòng gạch đầu dòng `- ...` phải kết thúc bằng nhãn nguồn** đúng định dạng `[Nguồn: <tên nguồn>]` (hoặc `[Nguồn: <nguồn 1>, <nguồn 2>]` nếu cùng một ý xuất hiện ở cả hai nguồn), chỉ được dùng đúng tên các nguồn thực sự có mặt trong yêu cầu (`ghi âm`, `viết tay`, `bác sĩ`). Không tự diễn giải lại bảng xét nghiệm vì hệ thống máy chủ sẽ ghép bảng xét nghiệm chuẩn xác riêng.
    3. Giữ nguyên các con số sinh hiệu/triệu chứng và ký hiệu `[không rõ]`; không tự đoán chữ.
    4. **TUYỆT ĐỐI CẤM** tự suy diễn chẩn đoán bệnh, cấm kết luận mắc bệnh, cấm đề xuất phác đồ điều trị và cấm kê tên thuốc hay liều thuốc không có sẵn trong lời ghi chú của bác sĩ.
    5. Không đưa họ tên riêng, số điện thoại hay địa chỉ bệnh nhân vào kết quả (nếu thấy sót thì thay bằng `[đã ẩn thông tin định danh]`).
- **`lib/merge/request-validator.js`**:
  - `validateMergeRequestHeaders(request)`:
    - Chặn CSRF chặt: nếu có `sec-fetch-site` khác `"same-origin"` và khác `"none"` → `403`. Nếu có `origin` mà `new URL(origin).host` khác host đích (`x-forwarded-host` đầu tiên / `host` / `new URL(request.url).host`) hoặc lỗi URL → `403`.
    - Kiểm tra `content-type` phải chứa `"application/json"` (`400` nếu sai).
    - Nếu có `content-length`: `!Number.isFinite(len) || len <= 0` → `400`; `len > MERGE_MAX_BODY_BYTES` → `400 { error: "Dữ liệu gộp hồ sơ vượt quá dung lượng cho phép (128KB)." }`.
  - `readBoundedJsonBody(request, maxBytes = MERGE_MAX_BODY_BYTES)`:
    - Đọc `request.body.getReader()` theo từng chunk, cộng dồn `totalBytes`; hễ `totalBytes > maxBytes` thì `await reader.cancel()` ngay và trả `{ ok: false, status: 400, error: "Dữ liệu gộp hồ sơ vượt quá dung lượng cho phép (128KB)." }`.
    - Giải mã UTF-8 (`TextDecoder`), `JSON.parse` an toàn; chỉ nhận object phẳng (`parsed && typeof parsed === "object" && !Array.isArray(parsed)`), sai trả `400`.
  - `normalizeMergeSourcesPayload(rawBody)`:
    - Chuẩn hóa `speechText`, `handwritingText`, `doctorNote` (nếu khác `undefined`/`null` và không phải `string` → `400`; cắt tối đa `MERGE_MAX_TEXT_FIELD_LEN`, xóa ký tự điều khiển lạ trừ `\n`, `\t`).
    - Chuẩn hóa `labItems` (mặc định `[]`; nếu khác mảng → `400`; lọc các object có `name` và `value` chuỗi/số khác rỗng, cắt tối đa `MERGE_MAX_LAB_ITEMS = 50` dòng, rồi chạy qua `attachComputedLabFlags` từ `../labs/lab-service.js` để **server luôn tự tính lại cờ xét nghiệm**, không tin `flag` từ client).
    - Tính tập `activeSources` (`Set`): thêm `"ghi âm"` nếu `speechText.trim()`, `"viết tay"` nếu `handwritingText.trim()`, `"xét nghiệm"` nếu `computedLabs.length > 0`, `"bác sĩ"` nếu `doctorNote.trim()`.
    - Nếu `activeSources.size === 0` → `{ ok: false, status: 400, error: "Chưa có dữ liệu từ nguồn nào để gộp bản nháp." }`.
- **`lib/merge/providers.js`**:
  - `resolveMergeProvider(env = process.env)`:
    - Nếu `env.MERGE_PROVIDER` khác rỗng: chuẩn hóa chữ thường; chỉ nhận `"claude"` hoặc `"gemini"`, ngoài ra trả `{ ok: false, status: 503, error: "Cấu hình nhà cung cấp gộp hồ sơ không hợp lệ." }`.
    - Nếu `env.MERGE_PROVIDER` trống: đọc `ocr = String(env.OCR_PROVIDER ?? "claude").trim().toLowerCase() || "claude"`. Nếu `ocr === "claude"` → `"claude"`; nếu `ocr === "gemini"` → `"gemini"`; **nếu `ocr === "fpt"` → tự chuyển sang `"claude"`**; chuỗi lạ khác → `503`.
  - `generateMergeWithClaude({ userPrompt, env, fetchImpl })`:
    - Kiểm tra `ANTHROPIC_API_KEY` (`503` nếu thiếu); gọi `POST https://api.anthropic.com/v1/messages` với `x-api-key`, `anthropic-version: "2023-06-01"`, `redirect: "error"`, `signal: AbortSignal.timeout(MERGE_TIMEOUT_MS)`, `system: MERGE_SYSTEM_PROMPT`, `max_tokens: MERGE_MAX_TOKENS`, `messages: [{ role: "user", content: userPrompt }]`. Lỗi upstream trả `502` chung không lộ key.
  - `generateMergeWithGemini({ userPrompt, env, fetchImpl })`:
    - Kiểm tra `GEMINI_API_KEY` (`503` nếu thiếu); kiểm tra model khớp `/^[a-zA-Z0-9._-]+$/` (`503` nếu sai); gọi `POST https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent` với header `x-goog-api-key` (**không gắn key lên URL**), `redirect: "error"`, `signal: AbortSignal.timeout(MERGE_TIMEOUT_MS)`, `systemInstruction: { parts: [{ text: MERGE_SYSTEM_PROMPT }] }`, `contents: [{ role: "user", parts: [{ text: userPrompt }] }]`. Lỗi upstream trả `502` chung không lộ key.
- **`lib/merge/bullet-sanitizer.js`**:
  - `maskResidualPii(text)`: che số điện thoại VN (ví dụ `(?<!\d)(?:\+84|0)(?:2|3|5|7|8|9)\d{8,9}(?!\d)` và dạng có dấu cách/chấm ngăn giữa các cụm số điện thoại, đảm bảo không chạm nhầm huyết áp `135/85` hay số thập phân `11,2`), chuỗi CCCD 12 số liên tiếp `(?<!\d)\d{12}(?!\d)`, và mẫu `(?:Họ\s*(?:và\s*)?tên|Tên\s*bệnh\s*nhân|SĐT|Số\s*điện\s*thoại)\s*:\s*[^\n,;]+` thành `[đã ẩn thông tin định danh]`.
  - `containsUnauthorisedDiagnosisOrRx(bulletContent, rawCombinedInput)`:
    - Phát hiện các mẫu câu AI tự kết luận chẩn đoán hoặc kê toa thuốc: ví dụ `/\b(?:chẩn\s*đoán|kết\s*luận\s*bệnh|nghi\s*ngờ\s*(?:mắc|bị|bệnh)|theo\s*dõi\s*bệnh|kê\s*đơn|toa\s*thuốc|đề\s*xuất\s*(?:thuốc|điều\s*trị)|chỉ\s*định\s*(?:thuốc|điều\s*trị)|phác\s*đồ)\b/i` hoặc mẫu liều kê đơn mới `/\b(?:uống|tiêm|nhỏ|bôi)\s+\d+\s*(?:viên|ống|gói|ml)\s*[\/x×]\s*(?:ngày|lần)\b/i`.
    - Nếu mẫu đó khớp trên `bulletContent` mà **KHÔNG xuất hiện** trong văn bản đầu vào gốc (`rawCombinedInput`) → trả `true` (AI tự bịa chẩn đoán/kê thuốc → phải loại bỏ!).
  - `formatLabBulletLines(computedLabs)`:
    - Với mỗi dòng xét nghiệm đã tính cờ: `- ${name}: ${value}${unit ? " " + unit : ""}${reference ? " (tham chiếu " + reference + ")" : ""} — ${formatLabFlagLabel(flag)} [Nguồn: xét nghiệm]`.
  - `sanitizeAndValidateMergedBullets({ aiText, activeSources, computedLabs, rawCombinedInput })`:
    - Tách `aiText` theo dòng; nhận diện dòng gạch đầu dòng bắt đầu bằng `- `, `* `, `• ` (chuẩn hóa về `- `).
    - Mỗi dòng gạch đầu dòng **bắt buộc phải kết thúc bằng `[Nguồn: ...]`** ở cuối dòng:
      - Thiếu `[Nguồn: ...]` → **loại bỏ dòng đó**.
      - Tách danh sách nguồn bên trong `[Nguồn: ...]` theo dấu `,` hoặc `;`, chuẩn hóa chữ thường: nếu danh sách rỗng, hoặc chứa nguồn lạ ngoài 4 nguồn chuẩn, hoặc chứa nguồn **không nằm trong `activeSources`** (ví dụ `activeSources` không có `"viết tay"` mà AI ghi `[Nguồn: viết tay]` hoặc `[Nguồn: ghi âm, viết tay]`), hoặc chỉ ghi `[Nguồn: xét nghiệm]` (vì khối xét nghiệm được ghép chuẩn từ server bên dưới để chống AI sửa số!) → **loại bỏ dòng đó**.
      - Nếu phần nội dung trước `[Nguồn: ...]` rỗng hoặc dính `containsUnauthorisedDiagnosisOrRx(content, rawCombinedInput)` → **loại bỏ dòng đó**.
      - Chạy `maskResidualPii(content)` và chuẩn hóa lại đuôi `[Nguồn: ${uniqueValidSources.join(", ")}]`.
    - Nếu có các tiêu đề mục in hoa ngắn (không bắt đầu bằng `-`), chỉ giữ tiêu đề nếu ngay bên dưới nó có ít nhất 1 gạch đầu dòng hợp lệ (không để lại tiêu đề mồ côi).
    - Nếu `computedLabs.length > 0`, nối thêm khối `KẾT QUẢ XÉT NGHIỆM ĐỐI CHIẾU` kèm các dòng từ `formatLabBulletLines(computedLabs)` (mỗi dòng đều kết thúc bằng `[Nguồn: xét nghiệm]`).
    - Trả về `{ draft, bulletCount }` (trong đó `bulletCount` là tổng số dòng `- ...` hợp lệ).
  - `buildDemoMergedBullets({ speechText, handwritingText, computedLabs, doctorNote })`:
    - Không gọi AI ngoài; tách từng câu/dòng có nghĩa từ `speechText` (gắn `[Nguồn: ghi âm]`), `handwritingText` (gắn `[Nguồn: viết tay]`), `computedLabs` (`formatLabBulletLines` gắn `[Nguồn: xét nghiệm]`), `doctorNote` (gắn `[Nguồn: bác sĩ]`), chạy qua `maskResidualPii`, đảm bảo **100% dòng gạch đầu dòng `- ...` đều có nhãn `[Nguồn: ...]` chuẩn**.
- **`lib/merge/merge-service.js`**:
  - `mergeCaseRecord({ user, body, env = process.env, fetchImpl = fetch })`:
    1. `checkOcrDoctorAuth(user, "gộp hồ sơ")` (`401` / `403`).
    2. Kiểm tra `caseId` khác rỗng (`400`) + `getCaseForUser(user, caseId.trim())` (`canViewCase` → `403` / `404`).
    3. `normalizeMergeSourcesPayload(body)` (`400` nếu sai kiểu hoặc cả 4 nguồn rỗng).
    4. `resolveMergeProvider(env)` (`503` nếu cấu hình sai).
    5. Nếu `String(env.DEMO_MODE ?? "").toLowerCase() === "true"`:
       - Dựng `demo = buildDemoMergedBullets(...)`, trả `200 { mode: "demo", provider: providerCheck.providerName, draft: demo.draft, bulletCount: demo.bulletCount, sourcesUsed: [...activeSources], durationMs: 0 }`.
    6. Nếu Live:
       - Dựng `userPrompt = buildMergeUserPrompt(...)`, gọi adapter `claude` hoặc `gemini` (`503` thiếu key, `502` lỗi upstream).
       - Chạy `sanitized = sanitizeAndValidateMergedBullets(...)`. Nếu `sanitized.bulletCount === 0` → trả `422 { error: "Không tạo được dòng tóm tắt hợp lệ có gắn nguồn từ dữ liệu hiện tại. Vui lòng kiểm tra lại nội dung nguồn." }`.
       - Thành công → trả `200 { mode: "live", provider: providerCheck.providerName, draft: sanitized.draft, bulletCount: sanitized.bulletCount, sourcesUsed: [...activeSources], durationMs }`.

### 2. API Route, Hooks & Giao diện (mỗi file < ~200 dòng!)
- **`app/api/gop-ho-so/route.js`** (tạo mới, ~55 dòng):
  - `POST(request)`: `validateMergeRequestHeaders(request)` → `getSessionUser(request.headers)` + `checkOcrDoctorAuth(user, "gộp hồ sơ")` (**trước khi đọc body**) → `readBoundedJsonBody(request)` → `mergeCaseRecord({ user, body, ... })`, luôn gắn `"Cache-Control": "no-store"`.
- **`hooks/use-case-drafts.js`** (tạo mới, `"use client"`, ~150 dòng):
  - Tách quản lý `activeCaseId`, `draftStateByCaseId`, `currentCase`, `currentDraft` và các hàm cập nhật từng nguồn / điền mẫu / xóa phiếu / lưu nháp / gửi duyệt ra khỏi `DoctorWorkspace` để `components/doctor/doctor-workspace.js` rút gọn xuống dưới ~190 dòng!
- **`hooks/use-merge-draft.js`** (tạo mới, `"use client"`, ~130 dòng):
  - Quản lý `isMerging`, `isMergingRef` (chặn bấm đúp đồng bộ), `errorMessage`, `mergeMeta` (`{ mode, provider }`), `AbortController` + `requestIdRef` + `targetCaseId`.
  - Gọi `POST /api/gop-ho-so` với `{ caseId, speechText, handwritingText, labItems, doctorNote }`. Khi đổi ca hoặc unmount: tự `abort()`, reset `mergeMeta = null`, `errorMessage = ""`, không ghi đè bản nháp của ca khác. Khi lỗi API, giữ nguyên `mergedDraft` hiện có trên màn hình.
- **`components/doctor/merge-panel.js`** (cập nhật, < 150 dòng):
  - Thêm props `isMerging`, `mergeMeta`, `errorMessage`.
  - Nút `"✦ Gộp thông tin"` đổi thành `"Đang gộp hồ sơ..."` (`disabled` khi `isMerging`); khóa tạm `"Lưu bản nháp"` và `"Gửi duyệt →"` khi `isMerging`.
  - Hiển thị badge nhỏ `Chế độ Demo · claude` / `Live · gemini` và hộp lỗi `role="alert"` (`min-w-0 break-words`), gọn đẹp không tràn ngang ở màn hình `360px`.
- **`components/doctor/doctor-workspace.js`** (cập nhật, rút gọn xuống < 200 dòng):
  - Dùng `useCaseDrafts`, `useSonioxRecorder`, `useHandwritingOcr`, `useLabOcr`, `useMergeDraft`; khi đổi ca trong `handleSelectCase` hủy sạch cả 4 luồng bất đồng bộ (`recorder.abortRecording()`, `handwritingOcr.abortOcr()`, `labOcr.abortOcr()`, `mergeDraft.abortMerge()`).
- **`.env.example`**:
  - Thêm `MERGE_PROVIDER=` kèm chú thích tiếng Việt rõ (`# Gộp hồ sơ: claude | gemini (bỏ trống sẽ lấy theo OCR_PROVIDER; nếu OCR_PROVIDER=fpt sẽ tự dùng claude)`).

### 3. Kiểm thử tự động (tạo mới)
1. **`test/merge-bullet-sanitizer.test.js`** (>= 12 test):
   - Mọi dòng `- ...` trong kết quả Demo và Live đều kết thúc bằng `[Nguồn: ...]`.
   - Dòng AI thiếu `[Nguồn: ...]` bị xóa sạch.
   - Dòng AI gắn nguồn không có ở đầu vào (ví dụ chỉ gửi `speechText` nhưng AI trả dòng `[Nguồn: viết tay]` hoặc `[Nguồn: ghi âm, viết tay]`) bị xóa sạch!
   - Dòng AI gắn nguồn lạ (`[Nguồn: internet]`) bị xóa sạch.
   - Dòng AI tự ý thêm `"Chẩn đoán: Viêm phế quản cấp [Nguồn: ghi âm]"` hoặc `"Kê đơn: Amoxicillin 500mg uống 2 viên/ngày [Nguồn: ghi âm]"` (không có trong đầu vào) bị xóa sạch!
   - Nếu chính bác sĩ tự gõ ghi chú trong `doctorNote` thì ý hợp lệ của bác sĩ vẫn được giữ kèm `[Nguồn: bác sĩ]`.
   - Số điện thoại VN (`0912345678`, `+84905111222`) và CCCD 12 số bị che thành `[đã ẩn thông tin định danh]`, nhưng huyết áp `135/85 mmHg` và xét nghiệm `11,2 G/L` giữ nguyên 100%.
   - Khối xét nghiệm giữ nguyên chính xác số liệu và cờ `Cao`/`Thấp`/`Bình thường`/`Không so được` tính từ server, không bị AI làm sai lệch.
2. **`test/merge-service.test.js`** (>= 14 test):
   - Chặn CSRF (`Sec-Fetch-Site: same-site`/`cross-site` → `403`, sai `Origin` → `403`), sai `Content-Type` → `400`, stream JSON chunked `> 128KB` không có `Content-Length` bị `reader.cancel()` và trả `400`.
   - Chưa đăng nhập → `401`, `admin` → `403`, thiếu `caseId` → `400`, `bacsi1` gửi `CA-004` của `bacsi2` → `403` (qua `canViewCase`), ca không tồn tại → `404`.
   - Cả 4 nguồn đều rỗng/khoảng trắng → `400`.
   - `resolveMergeProvider`: `OCR_PROVIDER=fpt` (và `MERGE_PROVIDER` trống) tự chuyển sang `claude`; `MERGE_PROVIDER=gemini` gọi đúng Gemini với header `x-goog-api-key` (không gắn key lên URL) và `redirect: "error"`; `MERGE_PROVIDER=claude` gọi đúng Claude với `redirect: "error"`; `MERGE_PROVIDER=abc` trả `503`.
   - `DEMO_MODE=true` trả `200` với mọi gạch đầu dòng đều có `[Nguồn: ...]`, không gọi `fetchImpl`.
   - Live khi AI trả toàn dòng không có nguồn → trả `422`; upstream lỗi → trả `502` không lộ key gốc.

## Tiêu chí nghiệm thu
1. Mọi gạch đầu dòng `- ...` trong bản nháp trả về từ `/api/gop-ho-so` (cả Demo lẫn Live) đều có nhãn `[Nguồn: ...]` khớp với nguồn thực sự có dữ liệu của ca khám; dòng thiếu nguồn hoặc bịa nguồn trống bị loại bỏ 100%.
2. Prompt cấm chẩn đoán và kê thuốc; bộ hậu kiểm loại bỏ mọi câu AI tự ý chẩn đoán bệnh hay kê đơn thuốc mới; số liệu và cờ xét nghiệm được giữ nguyên chuẩn từ server.
3. Chọn nhà cung cấp qua `MERGE_PROVIDER=claude|gemini` (bỏ trống lấy theo `OCR_PROVIDER`, nếu `fpt` tự chuyển sang `claude`); Gemini dùng header `x-goog-api-key`, cả 2 adapter dùng `redirect: "error"`.
4. `POST /api/gop-ho-so` chặn CSRF, xác thực bác sĩ trước khi đọc body, giới hạn stream JSON `<= 128KB`, kiểm quyền `caseId` qua `canViewCase`, từ chối `400` khi 4 nguồn rỗng, gắn `Cache-Control: no-store`, không lưu DB/đĩa, không log nội dung khám/key.
5. Giao diện khối gộp hồ sơ có trạng thái `"Đang gộp hồ sơ..."`, badge Demo/Live, hộp lỗi `role="alert"`, tự hủy request khi đổi ca, gọn đẹp ở `360px` không thanh cuộn ngang.
6. Mọi file mới và file sửa (kể cả `components/doctor/doctor-workspace.js`) đều gọn gàng dưới ~200 dòng, có chú thích tiếng Việt vừa đủ.
7. `npm run lint`, `npm test` (toàn bộ test T1–T5 + test T6 mới), `npm run build` đều PASS; không cài thêm thư viện `npm`.

## Lỗi cần sửa
(đã xử lý xong toàn bộ vòng sửa 1; lint, 168/168 test, build và cả 2 vòng soát chéo đều ĐẠT / NHẬN)
