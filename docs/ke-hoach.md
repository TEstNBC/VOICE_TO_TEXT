# Kế hoạch T7: Duyệt hồ sơ + 5 trạng thái + Xuất file Word (.docx) từ mẫu (đã duyệt 17/12/2026)

## Quyết định đã chốt của người dùng
- Đã được người dùng đồng ý và phiên chính đã cài sẵn gói `docx` trong `package.json`. **TUYỆT ĐỐI KHÔNG cài thêm gói nào khác**, không quét `node_modules` vì danh sách export đã xác minh bên dưới:
  `import { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, HeadingLevel, AlignmentType, BorderStyle, ShadingType } from "docx";` (`await Packer.toBuffer(doc)` trả về `Buffer` ZIP OOXML `50 4B 03 04` ngay trên RAM).

## Ràng buộc bắt buộc
- **LƯU Ý BẮT BUỘC KHI CHẠY QUA CLI (`-p`)**: Tự đọc các file dự án cần thiết (`AGENTS.md`, `lib/doctor-workspace-helpers.js`, `lib/draft-merger.js`, `lib/cases.js`, `lib/ocr/ocr-service.js`, `lib/merge/request-validator.js`, `lib/merge/pii-and-rx-guard.js`, `lib/labs/lab-service.js`, `hooks/use-case-drafts.js`, `components/doctor/merge-panel.js`, `components/doctor/doctor-workspace.js`, `test/doctor-workspace-helpers.test.js`) và tạo/sửa file **trực tiếp**. **TUYỆT ĐỐI KHÔNG gọi `invoke_subagent` hay `run_workflow`**, KHÔNG đọc `.env`, KHÔNG chạy lệnh terminal.
- JavaScript thuần (không TypeScript). Không tạo `tailwind.config.js`. Chỉ dùng token màu trong `@theme` của `app/globals.css`.
- Đóng gói gọn theo từng thư mục trách nhiệm đơn nhất; **mỗi file code mới và file sửa đều dưới ~200 dòng**; có chú thích tiếng Việt vừa đủ ở đầu file và đầu mỗi hàm. Trong `lib/**` dùng import tương đối có đuôi `.js` để `node --test` chạy trực tiếp ESM.
- Giữ tương thích 100% với toàn bộ 168 unit test của T1–T6 (đặc biệt giữ hàm `getDraftStatusMeta` cũ trong `lib/doctor-workspace-helpers.js` hoạt động như cũ cho `test/doctor-workspace-helpers.test.js`, hoặc chỉ bổ sung trường mới mà không phá test cũ!).
- Bảo mật bắt buộc:
  - Tạo file `.docx` hoàn toàn trên RAM (`await Packer.toBuffer(doc)`), **tuyệt đối không ghi file `.docx` tạm xuống ổ cứng server**, không lưu ca khám vào DB, không `console.log`/`console.error` nội dung khám.
  - Hồ sơ xuất ra `.docx` **tuyệt đối không có họ tên bệnh nhân** (chỉ lấy mã ca `CA-...`, mã hồ sơ `HS-...`, tuổi, giới, phòng, loại khám, chuyên khoa từ dữ liệu ca trên server qua `getCaseForUser`, và tên/email bác sĩ ký từ phiên đăng nhập trên server — bỏ qua mọi trường định danh nếu client cố gửi chèn!), chạy `maskResidualPii` trên mọi dòng văn bản và tự tính lại cờ xét nghiệm qua `attachComputedLabFlags`.

## Cấu trúc thư mục đóng gói & Chi tiết triển khai

### 1. `lib/review/case-workflow.js` (tạo mới, < 180 dòng)
- Định nghĩa 5 trạng thái chuẩn (`CASE_WORKFLOW_STATUSES`):
  1. `"empty"` — `"Chưa có bản nháp"` (tone xám `border border-line bg-page text-muted`)
  2. `"draft"` — `"Bản nháp"` (tone xanh dương nhạt `border border-brand-soft-line bg-brand-soft text-brand-ink`; khi có `savedAt` hiển thị `"Bản nháp · Đã lưu HH:MM"`)
  3. `"pending_review"` — `"Chờ bác sĩ duyệt"` (tone cam `border border-alert-line bg-alert-soft text-alert-ink`)
  4. `"returned"` — `"Cần chỉnh sửa"` (tone cam `border border-alert-line bg-alert-soft text-alert-ink`)
  5. `"approved"` — `"Đã duyệt & ký"` (tone xanh lá `bg-ok-soft text-ok-ink`; khi có `approvedAt` hiển thị `"Đã duyệt & ký · HH:MM"`)
- Xuất danh sách 5 bước `WORKFLOW_STEPS` để render thanh tiến trình 5 bước gọn trên UI.
- Hàm `getWorkflowBadgeMeta(workflowStatus, { savedAt = "", approvedAt = "" } = {})` trả `{ label, toneClassName }`.
- Hàm `isCaseLockedForEditing(workflowStatus)`: trả `true` khi `workflowStatus === "pending_review" || workflowStatus === "approved"` (khóa sửa 4 nguồn và khóa `readOnly` ô `mergedDraft` để dữ liệu ký & xuất Word toàn vẹn 100%).
- Hàm `canExportWord(state)`: chỉ trả `true` khi `state?.workflowStatus === "approved" && state?.approvalConfirmed === true && Boolean(state?.mergedDraft?.trim())`.
- Hàm thuần `transitionCaseWorkflow(prevState, action)` xử lý các hành động:
  - `"EDIT_DRAFT"` (khi sửa/nhập `mergedDraft` hoặc gộp AI xong): nếu đang khóa (`pending_review`/`approved`) thì từ chối không đổi; nếu `nextText.trim() === ""` → `workflowStatus: "empty"` (trừ khi trước đó là `"returned"` mà vừa xóa hết thì vẫn không thể gửi duyệt); nếu có chữ → nếu đang `"empty"` đổi sang `"draft"`, nếu đang `"returned"` giữ `"returned"` (để bác sĩ biết đang sửa hồ sơ bị trả lại) hoặc khi bấm `"SAVE_DRAFT"` thì cập nhật `savedAt` và đặt `"draft"`.
  - `"SAVE_DRAFT"`: yêu cầu `mergedDraft.trim()` khác rỗng; đặt `workflowStatus = "draft"`, `savedAt = action.timestamp`, `approvalConfirmed = false`.
  - `"SUBMIT_REVIEW"`: chỉ cho phép từ `"draft"` hoặc `"returned"` VÀ `mergedDraft.trim()` khác rỗng; chuyển sang `workflowStatus = "pending_review"`, đặt `approvalConfirmed = false`, `approvedAt = ""`, `approvedBy = ""`.
  - `"TOGGLE_APPROVAL_CONFIRM"`: chỉ cho phép khi `workflowStatus === "pending_review"`, đặt `approvalConfirmed = Boolean(action.checked)`.
  - `"RETURN_FOR_REVISION"`: cho phép từ `"pending_review"` (nút *"↩ Trả lại chỉnh sửa"*) hoặc từ `"approved"` (nút *"Mở khóa chỉnh sửa"*); chuyển sang `workflowStatus = "returned"`, xóa sạch `approvalConfirmed = false`, `approvedAt = ""`, `approvedBy = ""`, `exportedAt = ""`.
  - `"APPROVE_AND_SIGN"`: chỉ cho phép khi `workflowStatus === "pending_review"` VÀ `prevState.approvalConfirmed === true` VÀ `prevState.mergedDraft?.trim()` khác rỗng; chuyển sang `workflowStatus = "approved"`, đặt `approvedAt = action.timestamp`, `approvedBy = action.doctorLabel`.
  - `"MARK_EXPORTED"`: chỉ khi `canExportWord(prevState)` là `true`, ghi nhận `exportedAt = action.timestamp`.
  - Nếu hành động không hợp lệ → trả `{ ok: false, error: "<thông báo tiếng Việt rõ>", state: prevState }`; hợp lệ → `{ ok: true, state: nextState }`.

### 2. Thư mục mới `lib/word-export/` (mỗi file < 190 dòng)
- **`lib/word-export/constants.js`**:
  - `DOCX_MIME_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"`
  - `CLINIC_HEADER_TITLE = "PHÒNG KHÁM AN TÂM — CƠ SỞ 01"`
  - `DOCUMENT_MAIN_TITLE = "PHIẾU TỔNG HỢP THÔNG TIN BUỔI KHÁM"`
  - `WORD_EXPORT_DISCLAIMER = "Lưu ý an toàn: Tài liệu được tổng hợp từ nguồn ghi nhận buổi khám có gắn nhãn nguồn gốc và đã được bác sĩ kiểm tra, ký xác nhận. Hệ thống phần mềm không tự chẩn đoán và không tự kê đơn thuốc. (Dữ liệu mẫu Giai đoạn 1)."`
- **`lib/word-export/template-schema.js`**:
  - `buildSafeExportFilename(caseId)`: lọc chỉ giữ `[A-Za-z0-9-]`, trả `"Ho-so-" + safeId + ".docx"` (ví dụ `"Ho-so-CA-001.docx"`).
  - `prepareWordTemplateData({ caseRecord, doctorUser, payload })`:
    - Kiểm tra `payload?.workflowStatus === "approved"` và `payload?.approvalConfirmed === true` (`400 "Hồ sơ chưa được bác sĩ duyệt và ký xác nhận nên chưa thể xuất file Word."` nếu chưa đạt).
    - Kiểm tra `rawDraft = typeof payload?.mergedDraft === "string" ? payload.mergedDraft.trim() : ""` khác rỗng (`400` nếu rỗng, cắt tối đa `12000` ký tự, xóa ký tự điều khiển lạ trừ `\n`, `\t`).
    - Chạy `maskResidualPii` (từ `../merge/pii-and-rx-guard.js`) trên từng dòng của `rawDraft` (cũng xóa mọi ký tự điều khiển XML không hợp lệ `[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]` để Word không bao giờ báo lỗi corrupt XML!).
    - Chuẩn hóa `labItems` (nếu có, tối đa 50 dòng): làm sạch chuỗi, chạy `maskResidualPii`, tính lại cờ ở server bằng `attachComputedLabFlags` (từ `../labs/lab-service.js`) + nhãn `formatLabFlagLabel` (từ `../draft-merger.js`).
    - Chỉ lấy thông tin hành chính từ `caseRecord` của server (`caseId: caseRecord.id`, `recordCode: caseRecord.recordCode || caseRecord.id`, `ageGender: `${caseRecord.age} tuổi · ${caseRecord.gender}``, `department: caseRecord.department`, `roomAndTime: `${caseRecord.room || "—"} · ${caseRecord.visitTime || "—"}``, `visitType: caseRecord.visitType || "—"`) — **tuyệt đối không có trường tên bệnh nhân**.
    - Chỉ lấy thông tin người ký từ `doctorUser` của phiên server (`doctorLabel: doctorUser.name || doctorUser.email`), kèm `approvedAt` (làm sạch ngắn gọn `<= 32` ký tự, bỏ ký tự điều khiển).
- **`lib/word-export/docx-builder.js`**:
  - `async function buildMedicalRecordDocxBuffer(templateData)`:
    - Dùng `Document`, `Packer`, `Paragraph`, `TextRun`, `Table`, `TableRow`, `TableCell`, `WidthType`, `AlignmentType`, `BorderStyle`, `ShadingType` từ `"docx"`.
    - Font mặc định `"Be Vietnam Pro"` (cỡ 22 half-points = 11pt, tiêu đề lớn 28–32 half-points = 14–16pt, màu mã hex 6 ký tự không dấu `#` của `docx` khớp bảng màu dự án: `202A3B`, `778194`, `4168C8`, `26866F`, `AD4A27`, `E5E8ED`).
    - Cấu trúc 4 phần rõ ràng, chuyên nghiệp:
      1. Header đơn vị (`PHÒNG KHÁM AN TÂM — CƠ SỞ 01`), Tiêu đề chính (`PHIẾU TỔNG HỢP THÔNG TIN BUỔI KHÁM`), dòng trạng thái `Trạng thái hồ sơ: ĐÃ DUYỆT & KÝ`.
      2. **I. THÔNG TIN LƯỢT KHÁM** — Bảng 2 cột (`Mã ca khám`, `Mã hồ sơ`, `Tuổi / Giới tính`, `Chuyên khoa`, `Phòng / Giờ khám`, `Loại hình khám` — không có họ tên bệnh nhân).
      3. **II. NỘI DUNG GHI NHẬN ĐÃ DUYỆT (KÈM NGUỒN ĐỐI CHIẾU)** — Duyệt từng dòng của bản duyệt: dòng tiêu đề mục in đậm, dòng gạch đầu dòng `- ...` tách phần nội dung lâm sàng và phần `[Nguồn: ...]` cuối dòng (in nghiêng màu xám `778194`) để bác sĩ/hồ sơ đọc cực rõ.
      4. **III. BẢNG ĐỐI CHIẾU CHỈ SỐ XÉT NGHIỆM** — Nếu có `labItems`, dựng bảng 5 cột (`Chỉ số`, `Kết quả`, `Đơn vị`, `Tham chiếu`, `Đối chiếu`); nếu không có thì ghi `"Không đính kèm phiếu xét nghiệm trong phiên này."`.
      5. **IV. XÁC NHẬN CỦA BÁC SĨ PHỤ TRÁCH** — Khung chữ ký ghi `"Bác sĩ duyệt & ký xác nhận: <doctorLabel>"`, `"Thời điểm xác nhận: <approvedAt>"`, và đoạn `WORD_EXPORT_DISCLAIMER`.
    - Gọi `return await Packer.toBuffer(doc);` trả `Buffer` ngay trên RAM.
- **`lib/word-export/export-service.js`**:
  - `exportApprovedCaseDocx({ user, body, getCaseFn = getCaseForUser })`:
    1. `checkOcrDoctorAuth(user, "xuất hồ sơ Word")` (`401` / `403`).
    2. Kiểm tra `caseId` khác rỗng (`400`) + `getCaseFn(user, caseId.trim())` (`canViewCase` → `403` / `404`).
    3. Gọi `prepareWordTemplateData({ caseRecord, doctorUser: user, payload: body })` (`400` nếu chưa `approved` hoặc thiếu `approvalConfirmed` hoặc nháp rỗng).
    4. Gọi `buffer = await buildMedicalRecordDocxBuffer(prepared.data)` và trả `{ status: 200, buffer, filename: buildSafeExportFilename(caseRecord.id) }`.

### 3. API Route, Hooks & Giao diện (mỗi file < 200 dòng!)
- **`app/api/xuat-word/route.js`** (~60 dòng):
  - `POST(request)`: tái sử dụng `validateMergeRequestHeaders(request)` (CSRF `Sec-Fetch-Site` + `Origin`, `application/json`, `<= 128KB`) → `getSessionUser(request.headers)` + `checkOcrDoctorAuth(user, "xuất hồ sơ Word")` (**trước khi đọc body**) → `readBoundedJsonBody(request)` → `exportApprovedCaseDocx({ user, body })`.
  - Nếu lỗi trả JSON kèm `"Cache-Control": "no-store"`. Nếu `200` trả `new NextResponse(result.buffer, { status: 200, headers: { "Content-Type": DOCX_MIME_TYPE, "Content-Disposition": `attachment; filename="${result.filename}"`, "Cache-Control": "no-store" } })`.
- **`hooks/use-word-export.js`** (`"use client"`, ~120 dòng):
  - Gọi `POST /api/xuat-word` với `{ caseId, workflowStatus, approvalConfirmed, approvedAt, mergedDraft, labItems }`, chặn bấm đúp bằng `isExportingRef`, hủy `AbortController` khi đổi ca/unmount; khi nhận blob `.docx` thì kích hoạt tải file `Ho-so-CA-xxx.docx` bằng thẻ `<a download>` tạm rồi `URL.revokeObjectURL` ngay lập tức (không giữ blob thừa trên RAM).
- **Cập nhật `lib/doctor-workspace-helpers.js` & `hooks/use-case-drafts.js`**:
  - Thêm các trường workflow mặc định vào `createEmptyCaseDraft()` (`workflowStatus: "empty"`, `approvalConfirmed: false`, `approvedAt: ""`, `approvedBy: ""`, `exportedAt: ""`), vẫn giữ nguyên `getDraftStatusMeta` cũ để test T2b không bị gãy.
  - Trong `use-case-drafts.js`: tích hợp `transitionCaseWorkflow` và cờ `isLocked = isCaseLockedForEditing(currentDraft.workflowStatus)` chặn sửa 4 nguồn & bản nháp khi đang `pending_review` hoặc `approved`.
- **Tách `components/doctor/sources-grid.js`** (~95 dòng) & **Tạo `components/doctor/review-panel.js`** (~165 dòng) & **Sửa `merge-panel.js`, `doctor-workspace.js`**:
  - Tách lưới 4 nguồn vào `sources-grid.js` (truyền thêm `isLocked` để khóa nút Điền mẫu / Xóa phiếu / Ghi âm / Đọc OCR / sửa textarea nguồn khi hồ sơ đang chờ duyệt hoặc đã ký) giúp `doctor-workspace.js` gọn ~160 dòng!
  - `merge-panel.js`: dùng badge 5 trạng thái từ `getWorkflowBadgeMeta`, đặt `readOnly={isLocked}` cho ô bản nháp tổng hợp kèm dòng nhắc nhỏ khi đang khóa, nút `"Lưu bản nháp"` & `"Gửi duyệt →"` hiển thị/khóa đúng theo trạng thái.
  - `review-panel.js`:
    - Thanh tiến trình **5 trạng thái** trực quan (`1. Chưa có nháp` · `2. Bản nháp` · `3. Chờ duyệt` · `4. Cần chỉnh sửa` · `5. Đã duyệt & ký`), bố cục `grid-cols-2 sm:grid-cols-5` gọn đẹp ở `360px` không tràn ngang.
    - Khi ở `pending_review`: hiện ô checkbox **không tick sẵn** *"Tôi đã kiểm tra đối chiếu nội dung bản nháp với các nguồn gốc và chịu trách nhiệm chuyên môn trước khi ký."* + nút `"↩ Trả lại chỉnh sửa"` + nút `"✓ Duyệt & Ký hồ sơ"` (chỉ sáng khi đã tick checkbox).
    - Khi ở `approved`: hiện thông tin bác sĩ đã ký & giờ ký + nút chính **"↓ Xuất file Word (.docx)"** (`Đang tạo file Word...` khi đang tải) + nút phụ `"Mở khóa chỉnh sửa"` (hủy trạng thái ký về `"Cần chỉnh sửa"`).
    - Hộp lỗi `role="alert"` khi xuất Word lỗi.

### 4. Kiểm thử tự động (tạo mới)
1. **`test/case-workflow.test.js`** (>= 12 test):
   - Đủ 5 trạng thái và nhãn tiếng Việt chuẩn.
   - Chuyển đổi trọn vòng: `empty -> draft -> pending_review -> returned -> pending_review -> approved -> returned (mở khóa)`.
   - Chặn gửi duyệt khi nháp rỗng; chặn ký khi chưa tick `approvalConfirmed`; chặn sửa nháp khi đang `pending_review` hoặc `approved`; mở khóa từ `approved` xóa sạch `approvalConfirmed`, `approvedAt`, `approvedBy` và `canExportWord` trở về `false`.
2. **`test/word-export.test.js`** (>= 12 test):
   - Phân quyền & bảo mật `exportApprovedCaseDocx` / header: `401` chưa đăng nhập, `403` `admin`, `403` `bacsi1` xuất `CA-004` của `bacsi2` (`canViewCase`), `400` khi `workflowStatus` là `"draft"` hoặc `"pending_review"` hoặc `approvalConfirmed: false` hoặc `mergedDraft` rỗng.
   - Kiểm chứng file `.docx` thật sinh ra trên RAM (viết hàm đọc ZIP local file entries nhỏ gọn bằng `node:zlib` `inflateRawSync` có sẵn của Node.js, không cài thêm gói nào!):
     - Buffer bắt đầu bằng chữ ký ZIP OOXML `50 4B 03 04` (`PK\x03\x04`) và kích thước `> 2000` bytes.
     - Giải nén ZIP xác nhận có đủ `[Content_Types].xml` và `word/document.xml`, và `word/document.xml` là XML đóng mở thẻ hợp lệ.
     - Trong `word/document.xml` có chứa mã ca `CA-001`, mã hồ sơ `HS-2026-0101`, nội dung tiếng Việt có dấu, nhãn `[Nguồn: ghi âm]`, chỉ số xét nghiệm với cờ `Cao` tính lại từ server (bỏ qua cờ sai từ client), và tên bác sĩ ký từ session server.
     - **Chống rò PII**: dù cố tình chèn `patientName: "Trần Thị Mai"`, SĐT `0912345678`, CCCD `079203001234` và `approvedBy: "Kẻ giả mạo"` vào body request, bên trong `word/document.xml` có **0 chuỗi `"Trần Thị Mai"`, 0 `"0912345678"`, 0 `"079203001234"`, 0 `"Kẻ giả mạo"`**!

## Tiêu chí nghiệm thu
1. Đủ 5 trạng thái (`empty`, `draft`, `pending_review`, `returned`, `approved`), không tick sẵn ô xác nhận ký, khóa sửa dữ liệu khi `pending_review`/`approved`, mở khóa sửa lại tự hủy chữ ký cũ.
2. Chỉ hồ sơ ở trạng thái `approved` + `approvalConfirmed === true` mới xuất được Word (kiểm tra ở cả UI và backend `/api/xuat-word`).
3. `POST /api/xuat-word` chặn CSRF, xác thực vai `doctor` trước khi đọc stream JSON `<= 128KB`, kiểm quyền `caseId` qua `canViewCase`, trả binary `.docx` với `Content-Disposition: attachment; filename="Ho-so-CA-xxx.docx"` và `Cache-Control: no-store`, không ghi file xuống đĩa, không log nội dung khám.
4. Buffer `.docx` là gói OOXML hợp lệ (`PK\x03\x04`, có `[Content_Types].xml` và `word/document.xml` chuẩn), mở trực tiếp được trong Microsoft Word, có đầy đủ mã ca, nội dung tiếng Việt gắn nguồn, bảng xét nghiệm tính lại cờ ở server, chữ ký bác sĩ, và **0 tên bệnh nhân / 0 SĐT / 0 CCCD**.
5. Giao diện thanh 5 trạng thái, khung ký duyệt và nút xuất Word gọn đẹp ở `360px` không thanh cuộn ngang; mọi file code mới/sửa đều dưới ~200 dòng, có chú thích tiếng Việt vừa đủ.
6. `npm run lint`, `npm test` (toàn bộ 168 test cũ + test T7 mới), `npm run build` đều PASS.

## Lỗi cần sửa
(đã xử lý xong toàn bộ vòng sửa 1; lint, 195/195 test, build và cả 2 vòng soát chéo đều ĐẠT / NHẬN)
