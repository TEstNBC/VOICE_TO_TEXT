# Kế hoạch T68: gửi ảnh, phiếu XN và lời thoại vào kho tạm 72 giờ

Người dùng duyệt ngày 25/12/2026. Brief gốc là `docs/giao-viec/t68-gui-nguon-vao-kho-tam.md`; chỗ nào khác brief thì theo kế hoạch này.

## Mục tiêu
Bác sĩ bấm một nút "Lưu tạm cho Claude" để đưa ảnh ghi chú, phiếu XN và lời trao đổi của ca đang mở vào `case_source_temp`. Bác sĩ thấy hạn xoá, biết khi bản lưu đã cũ và tự xoá được. Không làm bản nháp Claude (T69), OAuth (T70) hay MCP (T71).

## Điểm khác brief và lý do

| Brief | Kế hoạch | Lý do |
| --- | --- | --- |
| Tự gửi khi vừa tích ô; lời thoại có nút riêng | Một nút cho cả ca | Ô tích chỉ ghi "đã được che họ tên và số điện thoại... trước khi gửi", không nói lưu lên máy chủ. Nút kèm câu giải thích mới là đồng ý lưu. |
| Không nói về yêu cầu đến muộn | Xoá bản cũ, gửi tuần tự, lỗi hoặc dừng thì xoá phần dở | Ảnh đã bỏ không quay lại kho. |
| POST không có `fileCount` | Bắt buộc `fileCount` | `saveTempSource` cần tham số này. |
| "Dùng lại `readBoundedMultipartFormData`" | Phải mở rộng hàm | Hàm chỉ trả `caseId`, `file`, `redactedConfirmed`. Trường tệp mặc định là `image`, nên phải truyền `{ fileField: "file" }`. |
| NFKC toàn bộ lời thoại | NFC, chỉ đổi ký tự fullwidth | NFKC biến `10⁹` thành `109`, `m²` thành `m2`. |
| PUT "≤ 128 KB" | Văn bản sau chuẩn hoá ≤ 128 KB, body JSON ≤ 260 KB | JSON có phần bọc và ký tự thoát. |
| Sửa `speech-source.js`; hook và thanh chưa rõ đặt đâu | Không sửa `speech-source.js`, `doctor-workspace.js`, `use-lab-ocr.js`; đặt ở `sources-grid.js` (116 dòng) | Các tệp kia đã 195 đến 197 dòng. `sources-grid.js` có sẵn mọi dữ liệu cần. |

## Cách chống yêu cầu cũ đến muộn
Mỗi ca chỉ có một thao tác tại một thời điểm, chặn bấm đúp bằng ref. Một lần lưu chạy như sau:
1. Chụp lại `{ caseId, files, labFile, text }` lúc bấm nút.
2. `DELETE` cả ca. Lỗi thì dừng, chưa gửi gì.
3. `POST` từng ảnh ghi chú, **từ seq lớn nhất về 1**, rồi tới phiếu XN, `PUT` lời thoại nếu có, và **ảnh seq 0 gửi sau cùng** (đổi khi chạy thử: F5 lúc đã gửi hết ảnh thì bộ thiếu phiếu vẫn trông như đủ).
4. Luôn chờ yêu cầu đang bay kết thúc. KHÔNG `abort` fetch, vì trình duyệt huỷ không chắc server đã dừng.
5. Lỗi hoặc bác sĩ dừng: `DELETE` phần gửi dở.
6. `GET` lại, và chỉ hiện trạng thái theo kết quả này.

Gửi ngược seq để bộ dở luôn thiếu seq 0. Nhờ vậy nhận ra bộ chưa đủ mà không cần đổi bảng; T71 dùng lại được hàm kiểm này.

| Tình huống | Kho tạm |
| --- | --- |
| Đang gửi | Khoá chọn/bỏ tệp và ô tích của mục 2, 3 ở ca đó. Nút Xoá đổi thành "Dừng và xoá". |
| Bỏ một tệp, bỏ hết tệp, bỏ tích sau khi đã lưu | Không tự xoá. Hiện cảnh báo bản lưu đã khác, vẫn còn trên máy chủ, hãy lưu lại hoặc xoá. |
| Lưu lại khi đã bỏ hết ảnh | `DELETE` đầu lượt làm ảnh cũ biến mất. |
| Đổi ca khi đang gửi | Gửi tiếp cho đúng ca cũ, kết quả ghi theo mã ca. |
| Rời màn hình trong app | Dừng trước tệp kế tiếp và cố xoá phần dở. |
| Đóng tab hoặc F5 | Có thể còn bộ dở, đã mã hoá, tối đa 72 giờ. Lần mở sau báo "chưa đủ". |

**Còn hở:**
- Ca chỉ có 0 hoặc 1 ảnh: gửi dở không nhận ra được từ kho; đã thêm hộp hỏi của trình duyệt khi rời trang lúc đang gửi.
- Hai tab hoặc hai máy của cùng bác sĩ lưu cùng ca một lúc có thể trộn tệp.
- Mất mạng hoặc proxy hết giờ sau khi server đã nhận đủ body thì bản ghi có thể tới sau lệnh xoá.

Muốn kín hẳn phải có mã lượt gửi trong DB. Để việc đó thành việc riêng trước khi dùng dữ liệu thật.

## Việc từng tệp

### 1. `lib/ocr/request-validator.js` (sửa)
Thêm vào object trả về của `readBoundedMultipartFormData`: `kind`, `seq`, `fileCount`, lấy bằng `formData.get(...)`. Không đổi các trường cũ.

### 2. `lib/temp-sources/transcript-text.js` (mới)
`prepareTranscriptForStore(text)`:
- Không phải chuỗi thì trả `""`.
- `normalize("NFC")`; đổi riêng `/[\uFF01-\uFF5E]/g` bằng NFKC; bỏ `/[\u200B-\u200D\u2060\uFEFF]/g`.
- Sau đó `maskResidualPii` (từ `../merge/pii-and-rx-guard.js`) rồi `trim()`.

### 3. `lib/temp-sources/upload-service.js` (mới)
Không import DB hay `temp-queries.js`; nhận `store`; import tương đối có đuôi `.js`.

`saveTempFile({ user, form, store })`:
- `checkOcrDoctorAuth(user, "lưu tạm nguồn ca khám")`.
- `kind` chỉ nhận `ghi_chu` hoặc `phieu_xn`. `loi_thoai` qua POST trả 400, để không né bước che.
- `redactedConfirmed !== "true"` trả 400.
- `seq` khớp `/^[0-4]$/`, `fileCount` khớp `/^[1-5]$/`, rồi mới `Number()` (tránh `Number("")` và `Number(null)` ra 0).
- `file` phải có `arrayBuffer`. Kiểm `file.size` trước, rồi đọc `new Uint8Array(await file.arrayBuffer())` trong `try/catch`.
- Kiểm bằng `validateHandwritingImage({ bytes, declaredMime: file.type })` hoặc `validateLabFile({ bytes, declaredMime: file.type })`. Cả hai trả `{ ok, mime, size }` hoặc `{ ok: false, status, error }`.
- Gọi `saveTempSource` với `mime: check.mime` (từ magic bytes), KHÔNG dùng `file.type`. Không truyền tên tệp.

`saveTempTranscript({ user, body, store })`:
- `text` không phải chuỗi, hoặc rỗng sau chuẩn hoá, trả 400 "Lời trao đổi đang trống."
- Lưu bằng `new TextEncoder().encode(...)`, `kind: "loi_thoai"`, `seq: 0`, `fileCount: 1`, `mime: "text/plain"`.

### 4. `lib/temp-sources/constants.js` (sửa)
Thêm `TEMP_SOURCE_MAX_JSON_BYTES = 260 * 1024`.

### 5. `app/api/nguon-tam/route.js` (mới, mẫu `app/api/ghi-chu-viet-tay/route.js`)
- Hàm `jsonNoStore` có đúng chuỗi `"Cache-Control": "no-store"`. Dùng `tempSourceStore` từ `@/lib/temp-sources/temp-queries`.
- `POST`: `validateOcrRequestHeaders(request)`, `getSessionUser`, `checkOcrDoctorAuth`, `readBoundedMultipartFormData(request, { fileField: "file" })`, `saveTempFile`. Giới hạn sẵn có: request 6 MB, tệp 5 MB.
- `PUT` và `DELETE`: `validateAdminMutationHeaders(request, max)`, đăng nhập và vai, `readBoundedAdminJsonBody(request, max)`, rồi xử lý. PUT dùng `TEMP_SOURCE_MAX_JSON_BYTES`; DELETE dùng mặc định 16 KB và gọi `deleteTempSources({ user, caseId: body.caseId, store })`. KHÔNG dùng `validateMergeRequestHeaders`/`readBoundedJsonBody`: chặn cứng Content-Length 128 KB và lỗi nói về "gộp hồ sơ".
- `GET`: đăng nhập rồi `listTempSources`. Không cần CSRF, vì không đổi dữ liệu của bác sĩ và trang khác nguồn không đọc được phản hồi.
- Bọc cả 4 phương thức trong `try/catch` không dùng biến lỗi, trả 503 câu cố định, vì `getSessionUser` ném lỗi khi DB hỏng.
- KHÔNG gọi `checkAiApiMode`, KHÔNG import `readTempSources`.
- Chưa cần giới hạn tốc độ: phải đăng nhập và ghi đè theo khoá, tối đa 11 dòng mỗi ca. Xem lại trước dữ liệu thật.

### 6. `lib/temp-sources/source-summary.js` (mới, hàm thuần, T71 dùng lại)
- `isCompleteSet(rows)`: seq liên tục từ 0, không thiếu.
- `summarizeTempSources(sources)`: số tệp từng loại, `hasTranscript`, `isIncomplete`, `earliestExpiresAt` (mỗi dòng có hạn riêng nên lấy hạn sớm nhất).
- `formatExpiry(iso)`: tự ghép `HH:mm dd/MM` bằng `padStart` theo giờ máy, không dùng `toLocaleString`.
- `isSnapshotStale(snapshot, current)`: so tham chiếu từng `File` và so nguyên văn lời thoại. Không so tên hay dung lượng (sửa 82 thành 83 vẫn cùng số byte).
- `needsReplaceConfirm(summary, current)`: đúng khi lần lưu mới thiếu loại hoặc ít tệp hơn bản đang lưu. Cần vì F5 làm mất tệp trên RAM.
- `getSaveBlockReason({ files, handwritingRedacted, labFile, labRedacted, text, isLocked, isRecordingBusy })`: trả câu lý do hoặc `""`. Có tệp chưa tích thì chặn cả lần lưu, không lặng lẽ bỏ qua. Lời thoại quá 128 KB cũng chặn.

### 7. `lib/temp-sources/client-sync.js` (mới, test được bằng `fetchImpl` giả)
- `fetchTempSources({ caseId, fetchImpl = fetch })` và `clearTempSources(...)`, trả `{ ok, status, data }`; lỗi mạng trả câu cố định.
- `sendCaseSources({ caseId, files, labFile, text, shouldStop, onProgress, fetchImpl })` theo trình tự ở trên, trả `{ ok, stopped, cleaned, error, status }`. Kiểm `shouldStop()` trước và sau mỗi yêu cầu, kể cả yêu cầu cuối. Phiếu XN gửi `seq=0`, `fileCount=1`.

### 8. `hooks/use-temp-sources.js` (mới)
- `useTempSources({ caseId })` trả `{ sources, loadStatus, snapshot, busy, progress, message, errorMessage, save, remove, reload }`. Mọi state lưu theo mã ca, giống `filesByCaseId` trong `use-handwriting-ocr.js`.
- `busy` là `""`, `"saving"`, `"stopping"` hoặc `"deleting"`. `remove()` khi đang lưu thì chỉ bật cờ dừng.
- `GET` khi đổi ca. Bỏ kết quả nếu ca đó đã có thao tác mới (đếm phiên bản bằng ref).
- Có hẹn giờ `GET` lại khi tới hạn sớm nhất, chờ ít nhất 60 giây để không lặp liên tục khi lệch giờ.
- Effect rời trang bật cờ dừng; phần setup phải đặt lại cờ (StrictMode chạy effect 2 lần). Chỉ ghi ref trong effect hoặc hàm sự kiện.

### 9. `components/doctor/temp-source-bar.js` (mới)
Chữ cố định:
- Tiêu đề: "Lưu tạm cho Claude".
- Giải thích: "Bấm lưu là đồng ý gửi ảnh, phiếu xét nghiệm và lời trao đổi của ca này lên máy chủ. Bản lưu được mã hoá, hết hạn sau tối đa 72 giờ. Lần lưu mới thay toàn bộ bản cũ."
- Cảnh báo: "Chỉ dùng dữ liệu giả. Lời trao đổi được tự che số điện thoại, CCCD, email; tên người, ngày sinh có thể không được che hết. Hãy tự xoá trước khi lưu."

Trạng thái:
- Đang gửi: "Đang gửi 2/4..."
- Đã lưu: "Đã lưu tạm cho Claude đến 10:15 28/12: 2 tệp ghi chú, 1 phiếu xét nghiệm, lời trao đổi."
- Đã cũ: "Nội dung đang mở khác bản lưu. Bản cũ vẫn còn trên máy chủ; hãy lưu lại hoặc xoá."
- Sau F5, có bản lưu nhưng không có snapshot: "Không so được bản lưu với nội dung đang mở; hãy lưu lại nếu đã sửa."
- Chưa đủ: "Bản lưu chưa đủ tệp, hãy lưu lại."
- Dọn phần dở thất bại: "Có thể còn phần gửi dở trên máy chủ, hãy bấm Xoá bản lưu tạm."
- 503 (thiếu `TEMP_SOURCE_KEY`, chưa có bảng, DB hỏng): "Kho lưu tạm chưa dùng được. Thử lại sau; nếu vẫn lỗi, báo người quản trị kiểm tra cấu hình." Không nêu tên biến môi trường.

Hành vi:
- Tải trạng thái lỗi thì tắt nút Lưu và hiện "Thử lại"; nút Xoá vẫn dùng được.
- Hỏi thay thế ngay trong thanh bằng 2 nút "Thay bản cũ" và "Giữ bản cũ", không `window.confirm`.
- Nút `min-h-11`, `w-full sm:w-auto`; khung `min-w-0`, `flex-wrap`, `break-words`; `role="status"` và `role="alert"`.
- **Ca khoá (chờ duyệt hoặc đã ký): không cho lưu, vẫn cho xoá.** Trạng thái duyệt chỉ nằm ở trình duyệt nên server không chặn được.

### 10. `components/doctor/sources-grid.js` (sửa)
- Gọi `const temp = useTempSources({ caseId })` tại đây, để hook sống qua lúc đổi ca.
- Đặt `<TempSourceBar key={caseId} ... />` sau `LabSource`, trước `DoctorNoteSource` (ghi chú bác sĩ không được gửi).
- Truyền `handwritingOcr.selectedFiles`, `handwritingOcr.isRedactedConfirmed`, `labOcr.selectedFile`, `labOcr.isRedactedConfirmed`, `currentDraft.speechText`, `recorder.isBusy`, `isLocked`.
- Chỉ với `HandwritingSource` và `LabSource`: `isLocked={isLocked || Boolean(temp.busy)}`. Giữ nguyên `isLocked` của `HandwritingNoteBar`.

### 11. `handwriting-source.js` (dòng 90) và `lab-source.js` (dòng 47)
Thay ngay trên dòng cũ, không thêm dòng: "không lưu tệp trên máy chủ" thành "chỉ lưu trên máy chủ khi bạn bấm Lưu tạm cho Claude". Các câu khác vẫn đúng, giữ nguyên: âm thanh (`speech-source.js`), file Word (`review-panel.js`), "Lưu văn bản" (`handwriting-note-bar.js`).

### 12. Test và tài liệu
- `test/nguon-tam-route.test.js` (service và kiểm tĩnh) và `test/nguon-tam-client.test.js` (hàm thuần, `sendCaseSources`), mỗi tệp dưới 200 dòng. Mẫu `makeStore` lấy từ `test/temp-sources.test.js`.
- `test/e2e-flow-audit.test.js` dòng 28: thêm `"app/api/nguon-tam/route.js"` vào `API_ROUTES`, trên cùng dòng (tệp đang 193 dòng).
- `README.md` dòng 57: thêm `/api/nguon-tam` vào danh sách route.
- Tôi không thấy test hiện có nào chắc chắn hỏng: không test nào kiểm câu "không lưu tệp trên máy chủ", và danh sách no-store là cố định nên không tự bắt route mới. Các test đếm dòng (`t64`, `t66`, `ocr-bo-tu-chuan`, `agent-run-ui`) vẫn áp dụng.

## Thứ tự làm
1. Tệp 1 đến 5 và `nguon-tam-route.test.js`.
2. Tệp 6, 7 và `nguon-tam-client.test.js`.
3. Tệp 8 đến 11.
4. `e2e-flow-audit.test.js` và README.
5. Claude chạy lint, test, build và phần chạy tay.

## `maskResidualPii` che được gì
- **Che được:** CCCD 12 số, SĐT Việt Nam viết bằng chữ số, email, phần sau nhãn "Họ tên:", "SĐT:", "Địa chỉ:"; tên viết hoa chữ đầu từ 2 từ ngay sau "Bệnh nhân" hoặc "tên là".
- **Không che được:** "chị Lan", tên IN HOA, tên đứng một mình, số đọc bằng chữ, ngày sinh, số BHYT.
- Không gắn `maskHonorificNames`: comment trong tệp đó ghi rõ không áp dụng diện rộng vì che nhầm.
- Không đọc hay che chữ trong ảnh/PDF. EXIF và metadata PDF được lưu nguyên, có thể chứa tên.

## Rủi ro
- Nút Lưu xoá bản cũ trước. Gửi lỗi thì mất bản cũ, nhưng tệp đang mở vẫn còn trên RAM để lưu lại.
- Ô "đã che" chỉ là lời xác nhận; server không kiểm được ảnh đã che thật chưa.
- Gửi tuần tự 5 tệp 5 MB qua mạng chậm sẽ lâu, nên cần tiến độ và nút dừng.

## Tiêu chí nghiệm thu

**Tự động**
1. `redactedConfirmed` thiếu hoặc `"false"`: 400, store không được gọi.
2. Tệp sai magic bytes, hoặc khai `image/png` nhưng là JPEG: 400. Tệp đúng: `mime` xuống store là mime thật, đối số không có tên tệp.
3. POST `kind=loi_thoai`, `seq` là `""`, `"1.5"`, `"5"`, hoặc `fileCount` thiếu, `"0"`, `"6"`: 400.
4. Lời thoại có `0912 345 678`, bản fullwidth và email: bytes xuống store không còn các giá trị đó. `10⁹/L` và `m²` giữ nguyên.
5. Lời thoại rỗng, toàn khoảng trắng, không phải chuỗi: 400. Sau chuẩn hoá quá 128 KB: 400.
6. CA-004 là 403, CA-999 là 404, admin 403, chưa đăng nhập 401, với cả tệp và lời thoại; store không được gọi.
7. `sendCaseSources` với 3 ảnh, 1 phiếu và lời thoại gọi đúng thứ tự DELETE, seq 2, 1, phiếu, PUT, seq 0; không có hai yêu cầu cùng lúc.
8. Lỗi hoặc dừng giữa chừng: không gửi tệp kế tiếp, có DELETE cuối, không báo `ok`. DELETE cuối lỗi thì `cleaned: false`. DELETE đầu lỗi thì không gửi gì.
9. `isCompleteSet` đúng với `[0,1,2]`, sai với `[1,2]` và `[0,2]`. Hạn hiển thị là hạn sớm nhất, dạng `HH:mm dd/MM`.
10. `isSnapshotStale` đúng khi đổi tệp cùng tên và cỡ, bỏ tệp, hoặc sửa lời 82 thành 83.
11. `getSaveBlockReason` chặn khi ca khoá, đang ghi âm, có tệp chưa tích, hoặc không có gì để lưu.
12. Tĩnh: route có no-store, kiểm header rồi đăng nhập rồi đọc body; không có `checkAiApiMode` và `readTempSources`.
13. Tĩnh: hook và thanh không có `localStorage`, `sessionStorage`, `process.env`, `window.confirm`, `file.name`; thanh có `min-h-11`; hai câu "không lưu tệp trên máy chủ" đã được thay.

**Chạy tay (Claude, PostgreSQL riêng, dữ liệu giả, `AI_API_ENABLED` tắt)**

14. lint, test, build đạt; mọi tệp code tạo hoặc sửa dưới 200 dòng; không có dependency mới.
15. `bacsi1`, CA-001: 2 ảnh, 1 PDF, lời thoại demo. Hiện hạn xoá; DB có đúng 4 dòng, cột `data` không đọc được.
16. Lưu 5 ảnh, bỏ còn 2, lưu lại: DB còn đúng 2 dòng `ghi_chu`. Bỏ hết ảnh rồi lưu: còn 0 dòng.
17. Mạng chậm, bấm "Dừng và xoá" khi đang gửi: DB về 0 dòng.
18. Đổi sang CA-002 khi CA-001 đang gửi: mọi dòng đều thuộc CA-001.
19. F5 khi đang gửi: lần mở sau báo chưa đủ, hoặc không có bản lưu; không báo "đã lưu" sai.
20. Xoá xong `GET` trả `sources: []`. Ca chờ duyệt: nút lưu tắt, nút xoá chạy.
21. Bỏ `TEMP_SOURCE_KEY`, rồi thử DB chưa có bảng: 503, đúng câu báo, không lộ SQL hay tên biến.
22. Origin lạ với POST, PUT, DELETE: 403. Chưa đăng nhập với cả 4 phương thức: 401.
23. Màn hình 360px không cuộn ngang, nút cao ít nhất 44px. `TEMP_SOURCE_TTL_MINUTES=2`: quá hạn thì trạng thái tự mất.

## Để lại cho việc sau
- **T69:** không thêm `SHOW_API_AI_BUTTONS`; T66 đã ẩn nút và chặn route bằng `AI_API_ENABLED`. Route `nguon-tam` độc lập với cờ này. Khi duyệt xong thì gọi `temp.remove()` trong `sources-grid.js`; nếu gọi thẳng `DELETE` thì lượt đang gửi có thể ghi lại sau khi xoá.
- **T71:** coi cả ca là hết hạn theo hạn SỚM nhất, vì ảnh seq 0 gửi sau cùng nên hết hạn sau cùng và một mình nó trông như bộ đủ. Dùng `isCompleteSet` trước khi trả ảnh. `escapeAngles` có chạy NFKC nên sẽ làm hỏng `10⁹`, cần xử lý ở T71.
- **Trước dữ liệu thật:** mã lượt gửi trong DB, giới hạn tốc độ, xoá EXIF và metadata PDF.

## Quyết định của người dùng

- Một nút "Lưu tạm cho Claude" cho cả ca, bấm mới gửi.
- Hiện nút ngay từ T68. Thanh có thêm dòng "Claude chưa đọc được bản lưu này cho tới khi kết nối xong." (bỏ ở T71).

## Chia phần

- **PHẦN A (server):** mục 1 đến 5, `test/nguon-tam-route.test.js` (trừ phần kiểm tĩnh hook và thanh ở tiêu chí 13), mục 12 phần `e2e-flow-audit.test.js` và `README.md`.
- **PHẦN B (hàm phía trình duyệt):** mục 6, 7 và `test/nguon-tam-client.test.js`.
- **PHẦN C (giao diện, làm sau khi A và B xong):** mục 8 đến 11 và `test/nguon-tam-giao-dien.test.js` (kiểm tĩnh, tiêu chí 13).

Mỗi lượt chỉ làm đúng phần được giao và chỉ sửa tệp của phần đó; phần khác có người khác đang làm cùng lúc trong thư mục này.

## Luật cho người viết code

- Chỉ sửa file, làm liền một mạch tới khi xong, không dừng sau câu báo tiến độ. Không đọc `.env*` (trừ `.env.example`), không đọc `node_modules`, không đọc ngoài thư mục này. Không gọi `codex_delegate`. Không commit, push.
- Mỗi tệp dưới 200 dòng. Comment tiếng Việt ở chỗ quan trọng. Không `console.*` trong app, components, hooks, lib. Không thêm thư viện.
