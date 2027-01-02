# Nhật ký công việc

## 2026-12-16 - T0: nền dự án
- Làm: font Be Vietnam Pro, màu @theme từ ban-bac-si.html, .env.example, khung README.
- Lưu ý quy trình: code do phiên chính viết trực tiếp, KHÔNG qua agy (sai quy trình, đã nhận lỗi). Tester và reviewer đã chạy sau đó.
- File đổi: app/layout.js, app/globals.css, .env.example, README.md, .gitignore (thêm !.env.example).
- Tester: đạt (sửa lỗi .gitignore chặn .env.example). Reviewer: không có lỗi nặng; đã sửa BOM/mã hóa.
- Lint, build đạt. Còn lại: file chưa theo dõi (2 .zip, 2 thư mục bo-agent/cau-hinh-claude) cần bạn quyết định ignore hay commit.

## 2026-12-16 - T0b: trang chào thay trang mẫu
- Quy trình: planner -> bạn duyệt -> agy (Neon) -> tester -> reviewer nhẹ.
- File đổi: app/page.js.
- Tester đạt (lint, build; chưa có test; giao diện mới kiểm tra qua code). Reviewer: không lỗi nặng.
- Còn lại: chưa xem trình duyệt ở 360px, chờ bạn tự kiểm tra.

## 2026-12-16 - T1: đăng nhập Better Auth, 2 vai Bác sĩ/Admin, canViewCase, tài khoản demo
- Quy trình đa model: Planner (`Carbon`) -> bạn duyệt -> Coder `agy` (`Gemini 4 Neon (High)`, vì Claude Opus hết AI credits) -> Tester (`Carbon`, chạy DB PostgreSQL thật trên Docker + 17 unit test + HTTP E2E) -> Soát chéo vòng 1 (`Gemini 4 Hydrogen (High)`) + Soát chéo vòng 2 (`Gemini 4 Carbon`).
- File tạo mới (18): `docker-compose.yml`, `drizzle.config.js`, `lib/db/schema.js`, `lib/db/index.js`, `lib/auth.js`, `app/api/auth/[...all]/route.js`, `lib/permissions.js`, `lib/sample-cases.js`, `lib/session.js`, `lib/cases.js`, `app/api/cases/route.js`, `app/api/cases/[id]/route.js`, `app/login/page.js`, `app/logout-button.js`, `proxy.js`, `scripts/seed-demo.js`, `test/permissions.test.js`, `test/cases.test.js`.
- File sửa (4): `app/page.js`, `package.json`, `.env.example` (đã chuyển key Soniox sang `.env`), `README.md`.
- Kiểm thử (`Carbon`): `npm run lint` đạt, `npm test` 17/17 xanh, `npm run build` đạt. HTTP thực tế với Docker Postgres: chưa đăng nhập `/` -> `307 /login`, API -> `401`; tự đăng ký `/api/auth/sign-up/email` -> `400 EMAIL_PASSWORD_SIGN_UP_DISABLED`; `bacsi1` mở ca của mình (`CA-001`) -> `200`, mở ca của `bacsi2` (`CA-004`) -> `403`, mở `CA-999` -> `404`; `admin` mở ca khám -> `403`.
- Đánh giá model:
  - `Gemini 4 Neon (High)`: viết 22 file chuẩn xác trong 1 lượt (~4 phút), tương thích ngay `cacheComponents: true` của Next.js 16 mà không lỗi build.
  - `Gemini 4 Hydrogen (High)`: soát bảo mật sâu, tự đối chiếu mã nguồn nội bộ `better-auth@1.7.30` (`sign-up.mjs`, `update-user.mjs`), kết luận NHẬN (0 lỗi nặng, 4 góp ý nhẹ).
  - `Gemini 4 Carbon`: chạy kiểm thử E2E thực tế với Docker/HTTP chuẩn xác và soát độc lập tìm thêm góp ý nhẹ (`"type": "module"`, `pool.end()` đơn nhất, regex tĩnh trong `proxy.js`). Các góp ý nhẹ sẽ được gộp xử lý luôn ở T2.

## 2026-12-16 - T2: màn làm việc bác sĩ theo ban-bac-si.html (360px) + làm chặt 5 điểm nhẹ từ T1
- Quy trình đảo vai đa model: Planner (`Gemini 4 Carbon`) -> Coder chính `agy` (`Gemini 4 Hydrogen (High)`) -> Tester E2E (`Gemini 4 Carbon`) -> Soát chéo vòng 1 (`Gemini 4 Neon (High)`) + Soát chéo vòng 2 (`Gemini 4 Carbon`) -> Hoàn thiện 4 điểm nhẹ cuối (`Gemini 4 Neon (Medium)`).
- File tạo mới (3): `lib/draft-merger.js`, `app/doctor-workspace.js`, `test/draft-and-samples.test.js`.
- File sửa (9): `lib/sample-cases.js`, `app/page.js`, `app/globals.css`, `app/login/page.js`, `app/logout-button.js`, `proxy.js`, `scripts/seed-demo.js`, `package.json` (`"type": "module"`), `.env.example`.
- Kiểm thử (`Carbon`): `npm run lint` đạt, `npm test` 25/25 xanh (4 suite, 0 cảnh báo ESM), `npm run db:seed` đạt, `npm run build` đạt. HTTP thực tế xác nhận `bacsi1` chỉ thấy `CA-001..CA-003` (mở `CA-004` vẫn bị `403`), `bacsi2` chỉ thấy `CA-004..CA-005`, `admin` bị chặn không thấy bàn bác sĩ, không có tên bệnh nhân `"Trần Thị Mai"`, không log nội dung khám.
- Đánh giá thực nghiệm 3 model Gemini (theo yêu cầu trong `docs/chia-viec.md`):
  - `Gemini 4 Neon`: tốc độ ổn định, viết kiến trúc nhiều file (T1: 22 file) và sửa tinh chỉnh nhỏ (T2 polish: 46 giây) rất gọn; khi soát chéo phát hiện sắc bén lỗi dependency `useEffect` và reset `<input type="file">`.
  - `Gemini 4 Hydrogen`: rất mạnh cả khi viết giao diện lớn phức tạp (`app/doctor-workspace.js` responsive `360px` hoàn chỉnh trong 2 phút 47 giây, 0 lỗi build/lint ngay lượt đầu) lẫn khi soát bảo mật sâu (đối chiếu tận mã nguồn `better-auth`).
  - `Gemini 4 Carbon`: mạnh ở vai điều phối, lập kế hoạch chi tiết, chạy kiểm thử tích hợp thực tế (Docker Postgres + HTTP E2E) và đối chiếu chéo tỉ mỉ tới từng pixel bố cục `360px`.
- Lỗi còn lại: 0 (chờ người dùng tự kiểm tra trực quan ở viewport `360px` trên trình duyệt trước khi commit).

## 2026-12-16 - T2b: sắp xếp component + chú thích tiếng Việt
- Quy trình: kế hoạch -> bạn duyệt -> agy (Neon High) tách code -> Tester (Carbon, HTTP thật) -> soát chéo (Hydrogen High).
- Đổi cấu trúc: app/ chỉ còn trang và API; component chuyển sang components/auth, components/doctor (7 file theo từng khối), components/ui (toast, status-badge, source-card); hàm thuần sang lib/doctor-workspace-helpers.js (+7 test).
- Xóa: app/doctor-workspace.js (884 dòng), app/logout-button.js. File dài nhất còn 258 dòng.
- Thêm chú thích tiếng Việt đầu file và hàm cho components/**, app/page.js, app/login/page.js, lib/*.js, proxy.js (chỉ thêm comment).
- Kết quả: lint đạt, test 32/32, build đạt; HTTP: bacsi1 chỉ CA-001..003, mở CA-004 bị 403; bacsi2 chỉ CA-004..005; admin không thấy ca. Hydrogen: NHẬN, 0 lỗi nặng.
- Còn lại: bạn tự xem giao diện bằng mắt (rộng và 360px) xem có giống trước không.
## Cách dùng AI (chốt 16/12/2026: phương án E)
- Giọng nói: Soniox qua key tạm. Đọc chữ viết tay, đọc phiếu xét nghiệm, gộp hồ sơ: gọi API từ backend qua lớp provider (T4, T6), chọn nhà cung cấp bằng `.env`.
- Ảnh phải được che họ tên và SĐT trước khi gửi đi. Chưa che thì không cho gửi.
- GĐ1 chỉ dùng dữ liệu giả. Trước khi dùng ca thật (GĐ2), xem lại: chuyển phần nhạy cảm sang nhà cung cấp trong nước hoặc tự host, và hỏi người am hiểu pháp lý về việc chuyển dữ liệu ra nước ngoài.

## 2026-12-16 - T3: ghi âm & nhận dạng giọng nói Soniox stt-rt-v6 (key tạm, WebSocket, Demo mode)
- Nhánh: `t3-soniox` (tách từ `main` sau khi merge PR #1).
- Quy trình đa model & vòng vá bảo mật:
  - Planner (`Carbon`) -> bạn duyệt -> Coder vòng 1 (`Gemini 4 Neon (High)`) -> Tester (`Carbon`: 50/50 test) -> Soát bảo mật vòng 1 (`Gemini 4 Hydrogen (High)` + `Reviewer Carbon`: phát hiện cần khóa bắt buộc `caseId` qua `canViewCase`, chặn CSRF `Origin`/`Sec-Fetch-Site` và giữ `pendingTokens` khi nhận gói `finished: true` rỗng) -> Coder vòng 2 (`Gemini 4 Hydrogen (High)` sửa + thêm 6 unit test) -> Tester chạy lại (`Carbon`: 56/56 test + HTTP CSRF/`canViewCase` đạt) -> Soát chéo vòng cuối (`Reviewer Carbon` + `Gemini 4 Neon (High)`: cùng kết luận **NHẬN**, 0 lỗi nặng).
- File tạo mới (9):
  - `lib/soniox/constants.js`, `lib/soniox/key-service.js`, `lib/soniox/transcript-assembler.js`, `lib/soniox/demo-stream.js`, `lib/soniox/live-client.js`
  - `app/api/soniox-key/route.js`
  - `hooks/use-soniox-recorder.js`
  - `test/soniox-key-service.test.js`, `test/soniox-transcript.test.js`
- File sửa (2): `components/doctor/speech-source.js`, `components/doctor/doctor-workspace.js`.
- Kết quả kiểm thử: `npm run lint` đạt, `npm test` **56/56** đạt (8 suite), `npm run build` đạt, quét 27 file bundle `.next/static/` 0 lộ `SONIOX_API_KEY`, không lưu âm thanh, không log lời nói.
- Lỗi còn lại: 0 (lưu ý vận hành khi lên VPS Nginx sau này: cấu hình `proxy_set_header X-Forwarded-Host $host;` để khớp kiểm tra `Origin`).

## 2026-12-16 - T4: đọc chữ viết tay /api/doc-chu, 3 nhà cung cấp (Claude/Gemini/FPT.AI), magic bytes & xác nhận che tên/SĐT
- Nhánh: `t4-ocr-viet-tay` (tách từ `main` sau khi merge PR #2).
- Quy trình đa model & vòng vá bảo mật:
  - Planner (`Carbon`) -> bạn duyệt -> Coder vòng 1 (`Gemini 4 Hydrogen (High)`) -> Tester (`Carbon`: 79/79 test) -> Soát bảo mật vòng 1 (`Gemini 4 Neon (High)` + `Reviewer Carbon` + quy tắc phương án E trong `docs/chia-viec.md`: phát hiện cần xác thực đăng nhập trước khi đọc `request.body` + giới hạn cứng stream chunked `<= 6MB`, khóa allowlist tên miền `api.fpt.ai`/`*.fpt.ai` + `redirect: "error"` chống SSRF, và thêm chốt chặn bắt buộc xác nhận đã che họ tên & SĐT trước khi gửi ảnh) -> Coder vòng 2 (`Gemini 4 Neon (High)` sửa + tách `lib/ocr/request-validator.js` + thêm unit test) -> Tester chạy lại (`Carbon`: 82/82 test + HTTP thực tế đạt) -> Soát chéo vòng cuối (`Gemini 4 Hydrogen (High)` + `Reviewer Carbon`: cùng kết luận **NHẬN**, 0 lỗi nặng, 0 lỗi nhẹ).
- File tạo mới (13):
  - `lib/ocr/constants.js`, `lib/ocr/file-validator.js`, `lib/ocr/request-validator.js`, `lib/ocr/ocr-service.js`
  - `lib/ocr/providers/shared.js`, `lib/ocr/providers/claude.js`, `lib/ocr/providers/gemini.js`, `lib/ocr/providers/fpt.js`, `lib/ocr/providers/index.js`
  - `app/api/doc-chu/route.js`
  - `hooks/use-handwriting-ocr.js`
  - `test/ocr-file-validator.test.js`, `test/ocr-service.test.js`
- File sửa (4): `components/doctor/handwriting-source.js`, `components/doctor/doctor-workspace.js`, `.env.example`, `docs/chia-viec.md`.
- Kết quả kiểm thử: `npm run lint` đạt, `npm test` **82/82** đạt (11 suite), `npm run build` đạt, quét `.next/static/` 0 lộ key, không lưu ảnh xuống đĩa/DB, không log nội dung khám.
- Lỗi còn lại: 0.

## 2026-12-16 - T5: đọc phiếu xét nghiệm ảnh/PDF (/api/doc-phieu-xn), hàm so khoảng tham chiếu thuần JS, đánh dấu cao/thấp
- Nhánh: `t5-phieu-xet-nghiem` (tách từ `main` sau khi merge PR #3).
- Quy trình đa model & vòng vá parser:
  - Planner -> bạn chốt 2 quyết định (`OCR_PROVIDER=fpt` tự chuyển sang `claude`; mọi giá trị bằng đúng cận là `normal`) -> Coder vòng 1 (`Gemini 4 Neon (High)`) -> Tester (`Carbon`: 126/126 test) -> Soát chéo vòng 1 (`Gemini 4 Hydrogen (High)` + `Reviewer Carbon`: phát hiện trùng khớp cần quét cặp ngoặc vuông cân bằng `[...]` trong `ai-lab-parser.js` khi lời dẫn AI có `[trang 1]`/`[không rõ]`, kèm hỗ trợ dấu trừ Unicode `−` và loại chuỗi đa khoảng Nam/Nữ) -> Coder vòng 2 (`Gemini 4 Hydrogen (High)` sửa + thêm unit test) -> Tester chạy lại (`Carbon`: 130/130 test đạt) -> Soát chéo vòng cuối (`Reviewer Carbon` + `Gemini 4 Neon (High)`: cùng kết luận **NHẬN**, 0 lỗi nặng).
- File tạo mới (11):
  - `lib/labs/constants.js`, `lib/labs/number-parser.js`, `lib/labs/reference-range.js`, `lib/labs/lab-file-validator.js`, `lib/labs/ai-lab-parser.js`, `lib/labs/lab-service.js`
  - `app/api/doc-phieu-xn/route.js`
  - `hooks/use-lab-ocr.js`
  - `test/lab-reference-range.test.js`, `test/lab-ai-parser-and-file.test.js`, `test/lab-service.test.js`
- File sửa (12): `lib/ocr/request-validator.js`, `lib/ocr/file-validator.js`, `lib/ocr/ocr-service.js`, `lib/ocr/providers/claude.js`, `lib/ocr/providers/gemini.js`, `lib/draft-merger.js`, `lib/doctor-workspace-helpers.js`, `components/doctor/lab-source.js`, `components/doctor/doctor-workspace.js`, `.env.example`, `test/draft-and-samples.test.js`, `test/doctor-workspace-helpers.test.js`.
- Kết quả kiểm thử: `npm run lint` đạt, `npm test` **130/130** đạt (19 suite), `npm run build` đạt, quét 0 từ cấm chẩn đoán trong toàn bộ output xét nghiệm, `/api/doc-chu` vẫn chặn PDF `400`, không lưu file, không log dữ liệu khám.
- Lỗi còn lại: 0.

## 2026-12-17 - T6: gộp thông tin hồ sơ /api/gop-ho-so (mỗi ý giữ nguồn, cấm chẩn đoán & kê thuốc, rút gọn DoctorWorkspace)
- Nhánh: `t6-gop-ho-so` (tách từ `main` sau khi merge PR #4).
- Quy trình đa model & vòng làm chặt hậu kiểm y khoa:
  - Planner (`Carbon`) -> bạn duyệt -> Coder vòng 1 (`Gemini 4 Hydrogen (High)`) -> Tester (`Carbon`: 159/159 test) -> Soát chéo vòng 1 (`Gemini 4 Neon (High)` + `Reviewer Carbon`: phát hiện cần siết regex SĐT không chạm mốc ngày–giờ lâm sàng `08-12-2026 09:30`, khóa tiêu đề mục in hoa, chống lách bộ lọc chẩn đoán qua câu phủ định mà vẫn bảo toàn câu tiền sử bệnh nhân, lọc newline trong `labItems` + chặn nhãn ghép `xét nghiệm`, và tách module để mọi file `< 200` dòng) -> Coder vòng 2 (`Gemini 4 Neon (High)` tách thêm `lib/merge/pii-and-rx-guard.js` + 9 unit test hồi quy) -> Tester chạy lại (`Carbon`: 168/168 test đạt, 11/11 file code `< 200` dòng) -> Soát chéo vòng cuối (`Reviewer Carbon` + `Gemini 4 Hydrogen (High)`: cùng kết luận **NHẬN**, 0 lỗi nặng, 0 lỗi nhẹ).
- File tạo mới (11):
  - `lib/merge/constants.js`, `lib/merge/pii-and-rx-guard.js`, `lib/merge/bullet-sanitizer.js`, `lib/merge/request-validator.js`, `lib/merge/providers.js`, `lib/merge/merge-service.js`
  - `app/api/gop-ho-so/route.js`
  - `hooks/use-case-drafts.js`, `hooks/use-merge-draft.js`
  - `test/merge-bullet-sanitizer.test.js`, `test/merge-service.test.js`
- File sửa (3): `components/doctor/merge-panel.js`, `components/doctor/doctor-workspace.js` (rút từ 335 dòng xuống 195 dòng), `.env.example`.
- Kết quả kiểm thử: `npm run lint` đạt, `npm test` **168/168** đạt (22 suite), `npm run build` đạt, 0 lộ key, 0 lưu DB/đĩa, 0 log nội dung khám.
- Lỗi còn lại: 0.

## 2026-12-17 - T7: duyệt hồ sơ + 5 trạng thái + xuất Word (.docx) từ mẫu (/api/xuat-word)
- Nhánh: `t7-duyet-xuat-word` (PR #6 đã merge nền T7) + `t7b-lam-chat-xuat-word` (bản làm chặt sau vòng soát chéo đa model).
- Thư viện đã xin phép và cài đặt: `docx` (tạo gói OOXML `.docx` thuần JS ngay trên RAM, không ghi file tạm xuống đĩa).
- Quy trình đa model:
  - Planner (`Carbon`) -> bạn duyệt kế hoạch & cho phép cài `docx` -> Coder vòng 1 (`Gemini 4 Neon (High)`) -> Tester (`Carbon`: 192/192 test + giải nén `word/document.xml`) -> Soát chéo vòng 1 (`Gemini 4 Hydrogen (High)` + `Reviewer Carbon`: phát hiện cần khóa `approvedAt` đúng định dạng `HH:MM` chống chèn PII, chạy `maskResidualPii` trước `.slice()`, khóa `isSourceBusy` khi ghi âm/OCR đang chạy, đồng bộ `TABLE_BORDERS` màu `E5E8ED` và rút `use-case-drafts.js` xuống `< 200` dòng) -> Coder vòng 2 (`Gemini 4 Hydrogen (High)` sửa + thêm 3 unit test) -> Tester chạy lại (`Carbon`: 195/195 test đạt, 19/19 file `< 200` dòng) -> Soát chéo vòng cuối (`Reviewer Carbon` + `Gemini 4 Neon (High)`: cùng kết luận **NHẬN**, 0 lỗi nặng).
- Cấu trúc đóng gói:
  - `lib/review/case-workflow.js` (5 trạng thái: `empty`, `draft`, `pending_review`, `returned`, `approved`)
  - `lib/word-export/` (`constants.js`, `template-schema.js`, `docx-builder.js`, `export-service.js`)
  - `app/api/xuat-word/route.js`, `hooks/use-word-export.js`, `hooks/use-case-drafts.js`
  - `components/doctor/sources-grid.js`, `components/doctor/review-panel.js`, `components/doctor/merge-panel.js`, `components/doctor/doctor-workspace.js`
  - `test/case-workflow.test.js`, `test/word-export.test.js`
- Kết quả kiểm thử: `npm run lint` đạt, `npm test` **195/195** đạt (24 suite), `npm run build` đạt, giải nén XML `.docx` xác nhận 0 tên bệnh nhân / 0 SĐT / 0 CCCD / 0 giả mạo người ký, 0 ghi đĩa, 0 log nội dung khám.
- Lỗi còn lại: 0.

## 2026-12-17 - T8: khu Admin riêng (/admin — tài khoản & phiên, ma trận quyền, nhật ký truy cập)
- Nhánh: `t8-khu-admin` (chạy trên git worktree tách riêng từ `origin/main` để không xung đột với chuỗi PR `T7c` đang chạy song song).
- Quy trình đa model (soát bảo mật bắt buộc):
  - Planner (`Carbon`) -> bạn duyệt -> Coder `agy` (`Gemini 4 Neon (High)`) -> Tester (`Carbon`: bổ sung `test/admin-security.test.js`, tổng **218/218 test PASS**) -> Soát chéo bảo mật độc lập song song bởi 2 model (`Gemini 4 Hydrogen (High)` + `Reviewer Carbon`: cả hai đều kết luận **NHẬN**, **0 lỗi NẶNG**).
- File tạo mới (16):
  - `lib/admin/constants.js`, `lib/admin/request-validator.js`, `lib/admin/audit-memory.js`, `lib/admin/admin-queries.js`, `lib/admin/admin-service.js`
  - `app/api/admin/overview/route.js`, `app/api/admin/users/route.js`, `app/admin/page.js`
  - `components/admin/admin-shell.js`, `components/admin/admin-workspace.js`, `components/admin/accounts-panel.js`, `components/admin/create-account-form.js`, `components/admin/permissions-matrix-panel.js`, `components/admin/access-log-panel.js`
  - `test/admin-service.test.js`, `test/admin-security.test.js`
- File sửa (3): `lib/permissions.js` (bổ sung `canAccessAdmin` `fail-closed`), `app/page.js` (nút dẫn sang `/admin` cho tài khoản quản trị), `test/permissions.test.js`.
- Kết quả kiểm thử: `npm run lint` đạt, `npm test` **218/218** đạt (27 suite), `npm run build` đạt, 19/19 file mới & sửa đều `< 200` dòng, bác sĩ vào `/admin` bị chặn ngay ở Server Component trước khi truy vấn DB và gọi `/api/admin/**` bị chặn `403` kèm `Cache-Control: no-store`, 0 lộ `password`/`token`, 0 dữ liệu bệnh nhân.
- Lỗi còn lại: 0 lỗi nặng (góp ý nhẹ có thể gộp tinh chỉnh ở T9 nếu cần: thêm biến đếm tuần tự cho ID `audit-memory` khi ghi >1 sự kiện trong cùng 1ms, ghi thêm log `403` khi bác sĩ gõ thẳng URL `GET /admin`, và mở rộng `w-full sm:flex-1` cho ô tìm kiếm tài khoản ở `360px`).

## 2026-12-17 - T9: soát tổng thể cả dự án (T0..T8), hoàn thiện README.md, kiểm chứng luồng đầu–cuối & phân định Chạy thật vs Mô phỏng
- Nhánh: `t9-soat-tong-the` (tạo từ `origin/main` sau khi gộp xong `T0..T8` và chuỗi `T7c`).
- Quy trình đa model (soát bắt buộc khép lại Giai đoạn 1):
  - Planner (`Carbon`) -> bạn duyệt -> Soát chéo chỉ đọc toàn bộ dự án `T0..T8` bằng `agy` (`Gemini 4 Hydrogen (High)`: **0 lỗi NẶNG**, tổng hợp các điểm tinh chỉnh nhỏ và bảng đối chiếu mã nguồn thực tế) -> Coder `agy` (`Gemini 4 Neon (High)`) hoàn thiện `README.md`, xử lý các điểm tồn đọng nhỏ và viết bài kiểm thử trọn luồng -> Tester (`Carbon`: `npm run lint` PASS, `npm test` **221/221 PASS**, `npm run build` PASS, quét 28 file `.next/static/` có `0` khóa bí mật server) -> Soát chéo vòng cuối song song bởi 2 model (`Gemini 4 Hydrogen (High)` + `Reviewer Carbon`: cả hai đều kết luận **NHẬN**, **0 lỗi NẶNG**).
- File tạo mới (1): `test/e2e-flow-audit.test.js` (kiểm thử tích hợp khép kín `T1 -> T8`, cách ly `403` hai chiều Bác sĩ ↔ Quản trị viên, giải nén `.docx` trên RAM và quét tĩnh quy chuẩn bảo mật toàn dự án).
- File sửa (11): `README.md` (hướng dẫn đầy đủ GĐ1 + bảng 8 hạng mục **Chạy thật vs Mô phỏng / Giới hạn GĐ1**), `.env.example`, `docker-compose.yml` (`127.0.0.1:5432:5432`), `proxy.js` (thoát sớm `/_next/` & `/favicon.ico`), `app/api/cases/route.js`, `app/api/cases/[id]/route.js` (`Cache-Control: no-store`), `app/api/soniox-key/route.js` (xác thực bác sĩ trước khi đọc JSON body), `lib/soniox/key-service.js` (`redirect: "error"`), `lib/admin/audit-memory.js` (bộ đếm tuần tự `auditSeq` chống trùng ID trong `1ms`), `app/admin/page.js` (ghi cảnh báo `403` khi mở thẳng `GET /admin`), `components/admin/accounts-panel.js` (`w-full` cho ô tìm kiếm ở `360px` + `break-words`).
- Kết quả kiểm thử cuối Giai đoạn 1: `npm run lint` đạt, `npm test` **221/221** đạt (28 suite), `npm run build` đạt, 12/12 file mới & sửa của T9 đều `< 200` dòng, `0` rò rỉ khóa bí mật trong bundle trình duyệt.
- Lỗi còn lại: 0 lỗi nặng (toàn bộ `T0..T9` Giai đoạn 1 đã hoàn tất).

## 2026-12-17 - T14: lưu bền nhật ký khu quản trị vào PostgreSQL (admin_audit_log)
- Nhánh: `t14-nhat-ky-admin-vao-db` (thực hiện đúng theo bản giao việc `docs/giao-viec/t14-nhat-ky-admin-vao-db.md`, không lưu ca khám, không thêm thư viện, không đổi giao diện).
- File tạo mới (3): `lib/admin/audit-persist.js` (ghi bền bắn-và-quên `onConflictDoNothing` + dọn bản ghi cũ hơn `AUDIT_RETENTION_DAYS = 90`), `lib/admin/audit-merge.js` (gộp DB + RAM + phiên, lọc trắng DTO, khử trùng theo `id`, sắp xếp giảm dần và cắt 40 dòng), `test/admin-audit-db.test.js`.
- File sửa (7): `lib/db/schema.js` (thêm bảng `admin_audit_log` kèm index `admin_audit_log_created_at_idx`, không gắn FK tới `user`), `lib/admin/audit-memory.js` (thêm `setAdminAuditPersister`), `lib/admin/admin-queries.js` (thêm `queryAdminAuditEvents`), `lib/admin/admin-service.js` (197 dòng, gọi `loadMergedAdminAccessLogs` có fallback RAM), `app/admin/page.js`, `app/api/admin/overview/route.js`, `app/api/admin/users/route.js`, `README.md`.
- Migration & Kiểm thử: `npm run db:push` tạo bảng mới sạch sẽ (4 bảng cũ giữ nguyên dữ liệu); `npm run lint` sạch, `npm test` xanh toàn bộ (không ghi vào DB thật), `npm run build` đạt; đã kiểm chứng thực tế đổi vai trò qua lại + khởi động lại server trên cổng `3000` thấy nhật ký vẫn còn và `SELECT` xác nhận `0` mật khẩu/token trong `admin_audit_log`.

## 2026-12-17 - T17: nhật ký báo lỗi ghi và dọn bản ghi cũ thưa hơn
- Nhánh: `t17-nhat-ky-bien-bao-loi-don-dep` (việc nhỏ còn lại sau review T14, không đổi giao diện, không thêm thư viện).
- `lib/admin/audit-persist.js`: lỗi ghi xuống `admin_audit_log` vẫn không làm hỏng thao tác quản trị nhưng nay để lại MỘT dòng log cố định (không kèm nội dung sự kiện hay thông báo lỗi PostgreSQL), tối đa 1 lần mỗi phút. Lệnh dọn bản ghi cũ hơn 90 ngày chỉ chạy tối đa 1 lần mỗi giờ (trước đây sau mỗi lần ghi); lỗi dọn tách riêng và không báo vì nhật ký mới đã được lưu.
- `lib/admin/audit-retention.js` (mới, hàm thuần) + `test/admin-audit-retention.test.js` (mới, 5 test): nhịp dọn, nhịp báo lỗi, mốc 90 ngày.
- `test/e2e-flow-audit.test.js`: luật cấm `console.*` trong mã nguồn giữ nguyên, thêm MỘT ngoại lệ hẹp: chỉ `lib/admin/audit-persist.js` được đúng một `console.error` với chuỗi cố định (không biến, không template). Việc làm chặt thêm regex (bắt `console["error"]`, `console.info/debug/trace`) là việc sau, có từ trước T17.
- Thử trên PostgreSQL thật: 3 lần ghi lỗi liên tiếp chỉ in 1 dòng log và không ném lỗi; dọn chạy ở lần ghi đầu rồi không chạy lại trong cùng giờ.
- Việc còn lại: thêm đoạn ngẫu nhiên vào id sự kiện (chống trùng giữa nhiều tiến trình) sau khi PR T15 được merge (cùng sửa `audit-memory.js`).

## 2026-12-18 - T23: làm gọn cấu trúc thư mục dự án (docs 01->99, hook chặn ghi gốc & đồng bộ đa AI)
- Nhánh: `t23-lam-gon-thu-muc` (tạo từ `origin/main` sau PR #29, bảng chuyển file đã được người dùng duyệt).
- Nguồn luật duy nhất trong `.claude/rules/docs/`: `docs-placement.md` (File 1/2) và `asset-placement.md` (File 2/2 kèm danh sách ngoại lệ cấm dời chỗ); thêm script `scripts/sync-ai-config.mjs` (`npm run ai:sync`) tự động sinh sang `.agents/` (Antigravity) và `.codex/` (Codex CLI).
- Thêm hook `PreToolUse` (`.claude/hooks/chan-ghi-goc.mjs` trong `.claude/settings.json`) chặn cứng (`exit 2`) khi AI định tạo/ghi tệp lẻ ngoài danh sách cho phép ở gốc dự án, kèm unit test `test/project-layout-rules.test.js`.
- Tổ chức `docs/` thành các ngăn `01-tong-quan/` → `99-ghi-chu/` và bảng index 1 dòng/tệp tại `docs/README.md` (chuyển `HUONG-DAN.md` -> `docs/04-van-hanh/huong-dan-khoi-tao.md`, 2 tệp prototype `.html` -> `docs/06-design/`, tài liệu kỹ thuật/báo cáo -> `docs/02-ky-thuat/`, chia việc -> `docs/03-san-pham/`, prompt soát chéo -> `docs/05-mau/`; giữ cố định `docs/ke-hoach.md`, `docs/nhat-ky.md`, `docs/giao-viec/` cho `/giao-viec`); khởi tạo `assets/`, `data/`, `drizzle/` và cất gọn file tạm vào `tmp/` (`.gitignore`).

## 2026-12-18 - T24: xếp chỉ số xét nghiệm bất thường theo % mức lệch & nút ẩn/hiện chỉ số bình thường (+ lập 3 brief T24..T26)
- Nhánh: `t24-xn-muc-lech-an-binh-thuong` (tạo từ `origin/main` sau PR #30).
- Quy trình đa subagent trong Antigravity: Planner/Điều phối (`Gemini 4 Carbon High`, lập sẵn 3 brief `t24`, `t25`, `t26` trong `docs/giao-viec/` + cập nhật `docs/README.md`) -> Coder (`Gemini 4 Neon`) -> Tester (`Gemini 4 Carbon High`) -> Reviewer độc lập 2 vòng (`Gemini 4 Hydrogen`: vòng 1 bắt 4 ca biên toán học/reset state + 5 tinh chỉnh `360px` & IEEE-754 -> Coder vá + Tester thêm test hồi quy -> vòng 2 kết luận **NHẬN**, 0 lỗi nặng).
- Nâng giới hạn `LAB_MAX_ROWS = MERGE_MAX_LAB_ITEMS = WORD_MAX_LAB_ITEMS = 100`, `LAB_MAX_TOKENS = 8192`, `LAB_TIMEOUT_MS = 60_000`, `LAB_MAX_NAME_LEN = 120` và hỗ trợ ghép cột `"Hệ thống · Mục kiểm tra"` trong `lib/labs/ai-lab-parser.js` để đọc trọn *Thẻ kết quả toàn diện* 61 chỉ số (4 trang PDF) không bị cắt cụt; rút gọn `lib/labs/lab-service.js` từ 215 xuống 157 dòng.
- Tạo mới `lib/labs/lab-priority.js` (`analyzeLabItem`, `partitionAndSortLabItems`, `splitLabSystemAndName`) tính `% mức lệch` so với biên gần nhất & nhận diện chỉ số sát biên 10% (xử lý đủ `min === max`, `bound === 0`, chống tràn `Infinity`, sai số IEEE-754 và luôn tính lại cờ bằng `classifyLabValue`).
- Tách giao diện `components/doctor/lab-source.js` (132 dòng) + `components/doctor/lab-results-panel.js` (180 dòng): xếp chỉ số lệch mạnh nhất lên dòng đầu, mặc định ẩn chỉ số bình thường kèm nút `"Hiển thị N chỉ số bình thường"` / `"Ẩn..."` (tự reset khi đổi ca hoặc tải phiếu mới trong cùng ca, và hiện ghi chú rõ khi có `0 chỉ số bình thường`).
- Kiểm thử: `npm run lint` đạt, `npm test` **283/283** đạt (45 suites, thêm `test/lab-priority.test.js`), `npm run build` đạt, mọi file mới/sửa đều `< 200` dòng.

## 2026-12-18 - T25: đọc chữ viết tay phiếu "Bộ tứ chuẩn KCB Việt Y" & rà soát chữ chưa chắc `[... ?]`
- Nhánh: `t25-ocr-bo-tu-chuan-viet-y` (tạo từ `origin/main` sau PR #31).
- Quy trình đa subagent trong Antigravity: Điều phối (`Gemini 4 Carbon High`) -> Coder (`Gemini 4 Neon`) -> Tester (`Gemini 4 Carbon High`) -> Reviewer độc lập 2 vòng (`Gemini 4 Hydrogen`: vòng 1 bắt lỗi cắt dấu `:` bên trong ngoặc + lọc PII trên `contextLabel` + quy đổi CRLF `setSelectionRange` + tinh chỉnh `360px`/prompt giấy tự do/Gemini `MAX_TOKENS` rỗng -> Coder vá + Tester bổ sung test hồi quy -> vòng 2 kết luận **NHẬN**, 0 lỗi nặng).
- Tách `lib/ocr/ocr-prompt.js` (18 dòng, re-export qua `lib/ocr/constants.js`): bổ sung quy tắc chuyên biệt cho phiếu 2 trang *Bộ tứ chuẩn KCB Việt Y* (`--- TRANG 1/2 ---`, bắt buộc ghi `(trống)` cho ô không điền ở bảng pH/Nhiệt/PI 8×5 tránh dồn lệch cột, tách số đo thực tế với khoảng chuẩn khoanh đỏ `126±5`, giữ dấu `?` gốc bác sĩ viết, đọc ký hiệu dưới biểu đồ bộ mạch Trái/Phải và chuẩn hóa thẻ `[<chữ đọc tạm>?]` / `[không rõ]`), vẫn tương thích giấy viết tay tự do và che cả CCCD/BHYT/ngày sinh đầy đủ.
- Cập nhật `lib/ocr/providers/gemini.js` (106 dòng) và `lib/ocr/ocr-service.js` (175 dòng): truyền mặc định `maxTokens = OCR_MAX_TOKENS` (`8192`), trả cờ `truncated: finishReason === "MAX_TOKENS"` và báo lỗi rõ nghĩa gợi ý tách trang khi `MAX_TOKENS` rỗng.
- Tạo mới `lib/ocr/uncertain-markers.js` (73 dòng) + `components/doctor/handwriting-review-hint.js` (55 dòng) tích hợp vào `components/doctor/handwriting-source.js` (181 dòng): đếm `${len}/12.000` ký tự và hiển thị các chip `[... ?]` / `[không rõ]` (đã lọc PII trên nhãn) để bác sĩ bấm 1 chạm nhảy con trỏ tới đúng vị trí sửa trước khi lưu/gộp.
- Kiểm thử: `npm run lint` đạt, `npm test` **290/290** đạt (49 suites, thêm `test/ocr-bo-tu-chuan.test.js`), `npm run build` đạt, mọi file mới/sửa đều `< 200` dòng.

## 2026-12-19 - T26: gộp bản nháp & xuất file Word (.docx) đúng mẫu Bệnh án Phòng khám Việt Y
- Nhánh: `t26-gop-nhap-xuat-word-viet-y` (tạo từ `origin/main` sau PR #32).
- Quy trình đa agent: Coder song song (`Gemini 4 Hydrogen`: T26-A `lib/merge/*` & `lib/sample-cases.js`, T26-B `lib/word-export/*`) -> Tester tích hợp (`Gemini 4 Carbon`: `test/viet-y-merge-and-docx.test.js`, sửa khớp nối Phụ lục A & khử lặp Mục 3/4/5/6) -> Kiểm toán độc lập vòng 1 (**Codex `hard`** + **`Gemini Hydrogen (High)`**, do `claude-opus-5-5-medium` không còn trong danh sách `agy models` sau khi khởi động lại máy chủ) phát hiện 1 lỗ hổng `NẶNG` lách `containsUnauthorisedDiagnosisOrRx` qua các trường trích xuất trực tiếp (`bnConcern`, `glucose.context`, `thermals[].note`, `prLeft`/`prRight`/`irregularWave`, `pulseSummary`, `riskPriority`) + 4 tinh chỉnh -> đã vá sạch, thêm `test/viet-y-guard-regression.test.js` -> Reviewer vòng 2 (`Gemini Hydrogen (High)`) kết luận **NHẬN** (0 lỗi nặng).
- Nửa A (`lib/merge/*`, `lib/sample-cases.js`): tách `lib/sample-case-sources.js` (96 dòng) + `lib/sample-cases.js` (73 dòng, làm giàu `CA-002` với Bộ tứ chuẩn Việt Y giả lập); nâng `MERGE_MAX_TOKENS = 4096`; thêm `viet-y-extractor.js` (190 dòng, bọc `guardSnippet` kiểm tra chẩn đoán/kê đơn trái phép sau `maskResidualPii`) và `viet-y-draft-composer.js` (172 dòng, lắp đúng Mục `1/..6/` + `PHỤ LỤC A`, tự tính `BMI`, cảnh báo Glucose *sau ăn* vs *khi đói*, nhắc `[chờ ghi âm]`, ghép đủ cột 5 `| Sóng:`).
- Nửa B (`lib/word-export/*`): tách `xml-sanitizer.js`, `viet-y-draft-parser.js` (195 dòng), `docx-primitives.js`, `sections-1-to-3.js`, `section-4-bo-tu-chuan.js`, `viet-y-guidance-data.js`, `standard-guidance-7-to-12.js`, `sections-5-to-6-and-appendices.js` và `docx-builder.js` — header Phòng khám Việt Y, khung xanh `#EBF3FF`, highlight vàng `#FFF3CD` (kể cả ô Nhiệt/PI chưa chắc `[36,3?]`, `[3,5?]`), Bảng Nhiệt 3 vùng & Bảng PI 8 kinh tô đỏ `#FADBD8` ngoài ngưỡng (`Tay <=3,5 / >=9`, `Chân <=2,5 / >=7`), đầy đủ khung mẫu chuẩn Mục `7 → 12` & Dinh dưỡng *"Cá Đồng"*, Phụ lục A không trùng & Phụ lục B đủ tới 100 chỉ số (`FCE4EC` / `E3F2FD`).
- Kiểm thử: `npm run lint` đạt, `npm test` **298/298** đạt (51 suites), `npm run build` đạt, mọi file mới/sửa `< 200` dòng.

## 2026-12-21 - T27: điền thẳng vào form Word mẫu gốc Việt Y & chỉnh sửa trực quan trên tờ mẫu trước khi duyệt
- Nhánh: `t27-form-word-goc-va-chinh-sua-duyet` (Antigravity làm xong phần giao diện, Claude Code hoàn tất phần xuất Word).
- Xuất Word: đọc `assets/templates/viet-y-benh-an-mau.docx` vào RAM (cache) bằng `lib/word-export/ooxml-zip.js` (node:zlib + CRC32 thuần, không thêm thư viện), giữ nguyên 33 thành phần tĩnh (logo, watermark, QR Zalo, header/footer, styles) và chỉ thay `word/document.xml`. Mục `7/` → `12/` của mẫu giữ nguyên 100%.
- Điền theo neo `w14:paraId`: `ooxml-edit.js` (sửa đoạn/ô), `viet-y-tables-fill.js` (Bảng 1 thông tin ẩn danh, Bảng 2 Nhiệt, Bảng 3 PI 8×5, Bảng 4 Lục bộ), `viet-y-template-fill.js` (khung xanh `BẢN NHÁP` Mục 1–6, Top 10 xét nghiệm), `viet-y-appendix.js` (khung xác nhận + Phụ lục A/B), `ooxml-xml.js`. Ô ngoài ngưỡng tô `#FBE4E4`, ô trống/chưa chắc tô vàng `#FFF3CD`.
- Xóa 6 tệp dựng tài liệu từ đầu bằng thư viện `docx` (`docx-primitives`, `sections-*`, `section-4-*`, `standard-guidance-*`, `viet-y-guidance-data`); `docx-builder.js` viết lại. Gói `docx` còn trong `package.json` nhưng không còn được import.
- Giao diện (Antigravity): `components/doctor/viet-y-word-sheet.js`, `viet-y-word-tables.js`, `lib/merge/viet-y-editor-sync.js`, chỉnh `merge-panel.js` / `review-panel.js` theo luồng Bước 1 gộp & sửa trên tờ mẫu → Bước 2 duyệt → Bước 3 tải `.docx`.
- Kiểm thử: thêm `test/word-template-fill.test.js`, cập nhật mã màu/từ khóa mới ở 2 test T26; `npm run lint` đạt, `npm test` 302/302, `npm run build` đạt, mọi file `< 200` dòng. Chưa mở thử file bằng Microsoft Word thật (máy không có Word/LibreOffice) — chỉ kiểm ZIP/XML hợp lệ.

## 2026-12-24 - T45: sửa file Word xuất ra theo lỗi thấy trên hồ sơ giả CA-001
- Nhánh: `t45-sua-file-word`.
- Mạch lý: ô không có nguồn (kể cả 6 ô thốn/quan/xích) thành `[BS điền]`, không còn chữ mạch in sẵn của mẫu.
- Khung tham chiếu nhiệt bị tách vì bảng nhiệt là bảng nổi (`w:tblpPr`); khi có khung thì đưa bảng về trong dòng.
- Ghi chú `NHÁP:` bị cắt vì đoạn trong ô có thụt lề phải âm; đặt về 0 khi có ghi chú.
- Ô `Ngày:` chỉ nhận ngày thật, chiều cao trống thì `[BS điền]`; thêm một dòng cảnh báo trên Mục 7/.
- Soát bố cục bằng Microsoft Word (xuất PDF, hồ sơ giả đủ và thiếu dữ liệu); thêm `test/viet-y-sua-file-word.test.js`.

## 2026-12-24 - T49: tờ Word trên màn hình dựng từ đúng file mẫu của phòng khám
- Nhánh: `t49-to-word-dung-mau`. Ba agent làm song song (đọc mẫu, dữ liệu và ghi ngược, giao diện), phiên chính ghép và thử.
- Bỏ khung tự vẽ (`viet-y-word-sheet.js`, `viet-y-word-tables.js`). `GET /api/mau-word` trả file mẫu trống cho bác sĩ đã đăng nhập; trình duyệt điền bằng chính `fillVietYTemplateXml` của bản xuất Word rồi vẽ tờ A4 (`lib/word-preview/`, `components/doctor/word-paper*.js`).
- Sửa ngay trên tờ giấy: khung xanh `BẢN NHÁP`, ô nhiệt 4(d), ô PI 4(e). Mục 7/ → 12/ và Phụ lục chỉ xem. Giữ luật tự ghép của T46.
- Có phóng to, thu nhỏ, "Vừa khung"; từ 1024px chia 40/60, nhỏ hơn thì một cột.
- Màn hình cố ý khác file tải về ở 3 chỗ: tên bác sĩ ký, giờ duyệt, câu "đã được bác sĩ kiểm tra, ký xác nhận" (vì chưa duyệt).
- Khi Word chỉ in một phần (hoặc không in) một dòng ở 4(d), 4(e), tờ giấy hiện nguyên dòng đó kèm lời báo.
- Giới hạn: không ngắt trang, không hiện chân trang, chỗ xuống dòng có thể lệch chút so với Word.

## 2026-12-24 - T50d: số PI giữ đủ phần thập phân và không bị gán nhầm giữa các kinh khi ra file Word
- Nhánh: `t50d-pi-thap-phan-nhieu-kinh`. Code do agy viết theo brief `docs/giao-viec/t50d-pi-thap-phan-nhieu-kinh.md`, Claude chỉ soát, chạy lại lint/test/build và gọi reviewer độc lập.
- `parsePiRows` tách dòng 4e theo đoạn của từng kinh (`lib/word-export/viet-y-pi-segments.js`): mỗi kinh chỉ nhận số trong đoạn của mình, giữ `4,2`, `4.2`, `4,2?`; không có đoạn riêng thì `[trống]`.
- Đã so kết quả với bản agy đầu tiên trên 469.618 dòng ngẫu nhiên, 0 khác biệt sau khi dọn code.
- Test T49 `word-preview-typing` sửa theo: dòng `Phổi: PI(T): 4,2; PI(P): 5,1` giờ in đủ nên không còn báo "in thiếu".

## 2026-12-25 - T55: soát màn hình chia đôi của bác sĩ và sửa 6 lỗi giao diện
- Nhánh: `t55-kiem-chia-doi`. Hai agent Claude kiểm bằng Chrome trên ca giả ở 360, 390, 768, 1024, 1366, 1920px; không lỗi nặng, không lỗi console.
- Khung sửa trên tờ không còn giãn ngang khi gõ chuỗi dài không dấu cách (cột `minmax(0,1fr)` và `overflow-wrap:anywhere`); khung sửa mượn lề tờ giấy nên ở 360px rộng 252px (trước 207px).
- Màn cảm ứng: ô số đo nhiệt/PI cao tối thiểu 28px thật; nút "Sửa" chỉ hiện khi rê chuột hoặc dùng bàn phím, không đè chữ, bấm thẳng vào khung để sửa.
- Thông báo (toast) hiện ở đầu màn hình điện thoại để không che nút "Tải file Word"; từ `sm:` trở lên giữ như cũ.
- Cửa sổ thấp (650px): hạ chiều cao tối thiểu của tờ giấy (`lg:min-h-64`) nên khung hiện trọn, chỉ còn một thanh cuộn; thanh thu phóng dính đầu cột từ `lg:`.
- Chưa kiểm: ghi âm Soniox thật, OCR ảnh/PDF thật, mở file Word bằng Microsoft Word, gõ trên điện thoại thật. Chữ lạ `gggood` nằm sẵn trong file mẫu Word của phòng khám, chờ người dùng quyết.

## 2026-12-25 - T57: tách 6 file sát ngưỡng 200 dòng, không đổi hành vi
- Nhánh: `t57-tach-file-sat-200`. Ba agent Claude làm song song, mỗi agent một cặp file; Claude soát diff, chạy lại lint/test/build và gọi reviewer độc lập.
- Tách helper sang file mới cùng thư mục, file gốc giữ nguyên export: `lib/admin/audit-memory.js` (198→130) + `audit-memory-helpers.js`; `admin-service.js` (198→161) + `admin-service-helpers.js`; `lib/merge/bullet-sanitizer.js` (197→143) + `bullet-demo-builder.js`; `pii-and-rx-guard.js` (198→166) + `pii-guard-patterns.js`; `lib/word-export/viet-y-draft-parser.js` (198→145) + `viet-y-draft-parser-helpers.js`; `lib/soniox/live-client.js` (197→176) + `live-client-helpers.js`.
- Bài học: bản agent đầu của `live-client.js` quên `import` từ file helpers, lint/build/test vẫn lọt (ESLint của dự án không bật `no-undef`). Đã thêm import và kiểm bằng `eslint --rule no-undef` trên cả 12 file; nên kiểm kiểu này mỗi lần tách file.

## 2026-12-25 - T61: ô số đo (nhiệt, PI) có vùng chạm ngang rộng hơn trên điện thoại
- Nhánh: `t61-o-so-do-rong-hon`. Code do agy (`gemini-4-neon-medium`) viết theo brief `docs/giao-viec/t61-o-so-do-rong-hon.md`; Claude soát diff, chạy lại lint/test/build, đo bằng Chrome và gọi reviewer độc lập.
- `components/doctor/word-paper-cell.js`: thêm phần tử ẩn phủ rộng ra hai bên (chỉ khi `pointer:coarse`), bù theo độ thu nhỏ của tờ (`--cell-touch-x`); không đổi bề rộng thật nên bảng không lệch.
- Đo ở 360px: vùng chạm 38–55px (trước 18–34px); bấm ngoài mép ô vẫn mở ô sửa; máy tính không đổi; trang không tràn ngang.
- Test tĩnh `test/word-paper-cell-touch.test.js`.

## 2026-12-25 - T64: sổ tay triển khai VPS và sao lưu/khôi phục (chỉ tài liệu)
- Nhánh: `t64-van-hanh-trien-khai-sao-luu`. Tài liệu do agy (`gemini-4-neon-medium`) viết theo brief `docs/giao-viec/t64-van-hanh-trien-khai-sao-luu.md`; Claude đối chiếu từng sự thật với repo (18 biến môi trường, `docker-compose.yml`, `proxy.js`, `/api/soniox-key`, tên bảng) và sửa chỗ sai.
- Hai tệp mới ở `docs/04-van-hanh/`: `trien-khai-vps.md` và `sao-luu-va-khoi-phuc.md`. Chỗ chưa chốt ghi ở mục "Cần quyết" (nhà cung cấp VPS, tên miền, thời hạn tự xóa kể cả bản sao lưu, nơi lưu ngoài VPS, mã hóa tệp sao lưu).
- Lỗi đã sửa: bản agy đặt `HOSTNAME=127.0.0.1` trong systemd, nhưng `next start` chỉ đọc cờ `-H`; đổi thành `npm start -- -H 127.0.0.1 -p 3000` để ứng dụng thật sự chỉ nghe nội bộ.
## 2026-12-25 - T65: test cho phiên ghi âm Soniox Live (`lib/soniox/live-client.js`)
- Nhánh: `t65-test-live-client`. Test do agy (`gemini-4-neon-medium`) viết theo brief `docs/giao-viec/t65-test-live-client.md`; Claude soát, chạy lại lint/test/build, tự thử "gây lỗi" và gọi reviewer độc lập. Chỉ thêm test, không đổi code trong `lib/`.
- Hai tệp mới: `test/soniox-live-client-helpers.test.js` (`isMicSupported`, `releaseMedia`, `detachAndCloseSocket`) và `test/soniox-live-client-session.test.js` (`openSonioxLiveSession` với đồ giả cho micro, `MediaRecorder`, `WebSocket`: không hỗ trợ micro, bị từ chối, luồng thường, `requestStop`, `abort`, lỗi giữa chừng, không giữ chunk âm thanh).
- Kiểm tra test có "răng": bỏ `import` khỏi `live-client.js` (đúng lỗi T57 từng lọt) thì 7 test đỏ; quên `track.stop()` thì 4 test đỏ; đã khôi phục code.
- T65b (vòng hai, cùng nhánh): `test/soniox-live-client-edge.test.js` (8 ca biên) do agy viết theo brief `docs/giao-viec/t65b-test-live-client-bien.md`: `abort()` trước khi xin micro xong (track vừa xin phải được dừng), micro bị rút (`track.onended`), `recorder.onerror`, `requestStop()` khi socket chưa mở, `onclose` khi đang dừng, hết thời gian chờ kết thúc, `new WebSocket` ném lỗi, `abort()` khi còn token tạm. Thử gây lỗi: bỏ dừng track ở `abort` sớm thì 1 test đỏ; vô hiệu timer hết giờ thì 1 test đỏ; đã khôi phục code.

## 2026-12-25 - T75: test cho `hooks/soniox-recorder-helpers.js` (xin khóa tạm, hẹn giờ Demo, chốt chặn phiên Live)
- Nhánh: `t75-test-soniox-recorder-helpers` (ban đầu đặt số T67, đổi sang T75 vì T67 đến T74 thuộc loạt kho lưu tạm và kết nối Claude). Test do một agent Claude viết theo brief `docs/giao-viec/t75-test-soniox-recorder-helpers.md` (agy hết hạn mức 5 giờ); Claude soát, chạy lại lint/test/build, tự thử gây lỗi và gọi reviewer độc lập. Chỉ thêm test, không đổi code trong `hooks/` hay `lib/`.
- Hai tệp mới: `test/soniox-recorder-helpers.test.js` (16 ca: `requestSonioxSessionKey` với `fetch` giả, `appendStreamedTranscript`, ba hàm hủy/đặt lại, `startDemoTranscriptTimer` với hẹn giờ giả) và `test/soniox-recorder-guard.test.js` (6 ca: chốt chặn `startGuardedLiveSession`, không callback nào chạy khi bác sĩ đã đổi sang ca khác).
- Thử gây lỗi (đã khôi phục code): bỏ chốt chặn `isActive` ở `onTranscript` → 2 test đỏ; gửi sai `caseId` → 1 test đỏ; nhận khóa live không phải chuỗi → 1 test đỏ; `abortActiveLiveSession` không đặt `null` → 1 test đỏ.

## 2026-12-25 - T67: kho lưu tạm 72 giờ cho nguồn ca khám (chỉ tầng server)
- Nhánh: `t67-kho-tam-72-gio`. Code do agy (`gemini-4-neon-medium`) viết theo `docs/ke-hoach.md`; Claude soát, thử trên PostgreSQL riêng dùng xong bỏ, viết `test/temp-queries.test.js` và sửa tài liệu sau soát; tester và reviewer độc lập kiểm.
- Tệp mới: `lib/temp-sources/{constants,crypto,temp-queries,temp-service}.js`, `scripts/xoa-nguon-tam.mjs` (`npm run temp:purge`), 2 tệp test. Sửa: bảng `case_source_temp` trong `lib/db/schema.js`, `AGENTS.md` (Ngoại lệ 2), `.env.example`, tài liệu vận hành.
- Đã thử thật: lưu 5 tệp song song, lưu lại 2 tệp không sót tệp cũ, database đặt giờ Việt Nam không lệch hạn, `pg_dump` không chứa dữ liệu kho tạm, khôi phục bản sao lưu cũ phải xóa bảng tạm trước.
- Còn lại: chưa có route/giao diện (T68); lỗi dọn chỉ nằm trong nhật ký máy chủ, chưa có cảnh báo; `.claude/rules/docs/asset-placement.md` còn câu cấm lưu ảnh chưa nhắc Ngoại lệ 2 (đã sửa).

## 2026-12-25 - T76: test cho helper admin và helper đọc chữ (chỉ thêm test)
- Nhánh: `t76-test-admin-ocr-helpers`. Hai agent Claude viết song song theo brief `docs/giao-viec/t76-test-admin-ocr-helpers.md` (agy chưa có token); Claude soát diff và sửa 2 ca lỏng do reviewer nêu.
- Hai tệp mới: `test/admin-helpers.test.js` (19 ca: DTO tài khoản không lọt `password/token`, nhật ký phiên che IP và không lộ token, làm sạch chuỗi, mốc thời gian, khóa chống trùng không nhập nhằng) và `test/ocr-helpers.test.js` (12 ca: lỗi thiếu khóa không lộ tên biến/giá trị khóa, lỗi upstream cố định, nhãn lạ giống tên người bị loại, giới hạn 60 ký tự, `nearestLabel`). Không đổi code sản phẩm.
- Thử gây lỗi (đã khôi phục): thêm `token` vào DTO, không che IP, lộ tên biến trong lỗi thiếu khóa, giữ ký tự điều khiển, khóa chống trùng nối bằng `|`, bỏ kiểm khóa rỗng, nới giới hạn 60 lên 600 → mỗi lần test đều đỏ.
- Đã chạy: lint, build đạt; test 1694/1695 (chỉ lỗi `.git` của worktree); reviewer ĐẠT.

## 2026-12-25 - T77: siết kiểm nguồn yêu cầu về same-origin, bỏ tên tệp khỏi thông báo chọn tệp
- Nhánh: `t77-csrf-same-origin`, theo brief `docs/giao-viec/t77-csrf-same-origin.md` (nguồn: lượt soát chỉ đọc 25/12). Agent Claude viết; Claude soát và tự thử lại.
- Sửa: `lib/soniox/key-service.js` và `lib/admin/request-validator.js` (header `sec-fetch-site` có mặt thì chỉ nhận `same-origin` hoặc `none`, `same-site` giờ bị 403, giống các route OCR và gộp), `lib/ocr/pick-files.js` (thông báo lỗi "Tệp N: ...", không còn tên tệp). Thêm `test/csrf-same-origin.test.js` (13 ca); sửa 1 ca cũ ở `test/ocr-nhieu-tep-pdf.test.js` đang khẳng định thông báo bắt đầu bằng tên tệp.
- Thử gây lỗi (đã khôi phục): đưa kiểm về kiểu cũ (chỉ chặn `cross-site`) → test mới đỏ; trả tên tệp lại vào thông báo → test đỏ.
## 2026-12-25 - T78: khu quản trị dùng được ở 360px (vùng chạm và cỡ chữ)
- Nhánh: `t78-admin-360px`, theo brief `docs/giao-viec/t78-admin-360px.md` (nguồn: lượt soát chỉ đọc 25/12). Agent Claude viết; Claude soát.
- Chỉ đổi class Tailwind ở `components/admin/*` và nút Hiện/Ẩn mật khẩu ở `app/login/page.js`: nút "Đổi vai trò", "Thu hồi phiên", làm mới, "☰ Danh mục" thêm `min-h-10` (cùng các nút lọc, đóng ngăn kéo, mục menu, gửi form, Thử lại); mọi `text-[10px]`/`text-[11px]` đổi thành `text-xs`; thêm `min-w-0`/`break-words` ở 2 chỗ để chữ lớn hơn không làm tràn ô hẹp. Không đổi chữ hiển thị hay logic.
- Chưa kiểm bằng mắt ở 360px, người dùng tự mở `/admin` ở khung hẹp để xem.
## 2026-12-25 - T79: đồng bộ tài liệu với mã (chỉ sửa chữ)
- Nhánh: `t79-dong-bo-tai-lieu`, theo brief `docs/giao-viec/t79-dong-bo-tai-lieu.md`. Đã sửa: `README.md` (9 bảng, ngoại lệ lưu trữ, đủ route/script, biến mới), `scripts/README.md`, `docs/04-van-hanh/trien-khai-vps.md` (thêm `AI_API_ENABLED`), `docs/02-ky-thuat/bao-mat-va-rui-ro.md` (3 chỗ), `docs/README.md`, `docs/nhat-ky.md`. Không đổi code.
## 2026-12-25 - T80: test trực tiếp cho các mẫu chặn PII và liều thuốc (chỉ thêm test)
- Nhánh: `t80-test-mau-pii-va-lieu-thuoc`. Test do agy (`gemini-4-neon-medium`) viết theo brief `docs/giao-viec/t80-test-mau-pii-va-lieu-thuoc.md`; Claude soát, bổ sung 2 ca "không"/"chưa" đứng riêng ở `NEGATION_CONTEXT_PATTERN` vì lúc thử lỗi cố ý ca cũ không bắt được.
- Hai tệp mới: `test/pii-guard-patterns.test.js` (15 ca cho mọi mẫu PII, chẩn đoán/kê đơn, phủ định, tự khai) và `test/dosage-rx-patterns.test.js` (6 ca cho mẫu liều, hàm tự khai một liều, hai hàm đối chiếu số liều với nguồn). Không đổi code sản phẩm.
- Thử gây lỗi (đã khôi phục): CCCD 11 số, mẫu email hỏng, bỏ "chưa" khỏi phủ định, `isSingleSelfReportedDose` luôn true, `dosageQuantitiesPresentInInput` luôn true → test đều đỏ.
- Lưu ý ghi trong test: `legacyDosagePresentInInput` dùng `includes` nên "2 vien" vẫn khớp trong "12 vien" (hàm cũ, chỉ miễn khi hàm mới cũng thấy số).
## 2026-12-25 - T81: test trực tiếp cho bộ đọc chỉ số sinh tồn, đường huyết và số PI (chỉ thêm test)
- Nhánh: `t81-test-bo-doc-chi-so-sinh-ton`. Test do agy (`gemini-4-neon-medium`) viết theo brief `docs/giao-viec/t81-test-bo-doc-chi-so-sinh-ton.md`; Claude soát.
- Ba tệp mới: `test/viet-y-vitals-reader.test.js` (`parseDecimal`, `cleanCellText`, `extractVitals4a`, `parsePhieuVitals`), `test/viet-y-vitals-scope-side.test.js` (lọc số cũ/trước đây/đích, tách tay trái/phải), `test/viet-y-glucose-pi.test.js` (khoảng chen glucose, `parsePhieuGlucose`, cặp PI/PR và `piValue`). Tổng 39 ca, không đổi code sản phẩm.
- Thử gây lỗi (đã khôi phục): 9 hàm bị thay bằng giá trị cố định (`parseDecimal`, `dropSincePhrase`, `isOldBefore`, `isOldAfter`, `hasTrailingAnalyte`, `isValidGlucoseGap`, `piValue`, `isOtherArmDoubtful`, `unclearArmAt`) → mỗi lần test đều đỏ.
- Hành vi cần biết (ghi trong test; reviewer báo mục đầu là lỗ hổng nhỏ cho lần soát sau): `unclearArmAt` với dòng mở đầu bằng nhãn ngắn `T:`/`P:` không đánh dấu số sau lời kể triệu chứng là không rõ tay, nên `extractVitals4a("HA T: 118/74, đau ngực P: 150/90")` nhận 150/90 làm HA tay phải (còn `parsePhieuVitals` thì để trống); `parsePhieuVitals` chỉ đọc Chuẩn I (HA hai tay, nhịp tim, SpO2), không đọc nhịp thở hay nhiệt độ; `makeOldValueFilter` giữ trạng thái theo từng ô nên phải tạo mới cho mỗi ô.
- Đã chạy: lint, build đạt; test chỉ lỗi `.git` của worktree.

## 2026-12-25 - T68: gửi ảnh, phiếu xét nghiệm và lời thoại vào kho tạm 72 giờ
- Nhánh: `t68-gui-nguon-vao-kho-tam`. Code do agy viết theo `docs/ke-hoach.md`: server và giao diện (`gemini-4-neon-medium`), hàm trình duyệt (`gemini-4-carbon-medium`). Claude soát, sửa lỗi, chạy thử; tester và reviewer độc lập kiểm.
- Tệp mới: `app/api/nguon-tam/route.js`, `lib/temp-sources/{transcript-text,upload-service,source-summary,client-sync}.js`, `hooks/use-temp-sources.js`, `hooks/use-leave-warning.js`, `components/doctor/temp-source-bar.js`, 4 tệp `test/nguon-tam-*.test.js`. Sửa: `sources-grid.js`, `handwriting-source.js`, `lab-source.js`, `lib/ocr/request-validator.js`, `README.md`.
- Lỗi Claude sửa khi chạy thử: mẫu email dùng chung chạy chậm bậc hai (chuỗi 128 KB mất khoảng 10 giây); "Dừng và xoá" lúc vừa gửi xong không xoá; F5 giữa chừng để lại bộ thiếu mà không báo (ảnh số 0 giờ gửi sau cùng, thêm hộp hỏi khi rời trang).
- Lỗi reviewer nêu, đã sửa: đồng hồ máy bác sĩ chạy nhanh thì bản hết hạn vẫn hiện "Đã lưu"; lệnh xoá lỗi khi bấm dừng bị nuốt; số điện thoại chen ký tự ẩn hoặc gạch nối lạ chưa được che.
- Đã thử bằng trình duyệt thật với PostgreSQL riêng: lưu, lưu lại, dừng, đổi ca, F5, hết hạn, mất bảng, thiếu khoá mã hoá, màn hình 360px.
- Còn lại: SĐT/CCCD viết tách nhóm lạ (`09 12 34 56 78`, `001 099 012 345`), email có dấu cách chưa được che; ca có 0 hoặc 1 ảnh gửi dở chưa nhận ra được; hai tab lưu cùng lúc có thể trộn tệp. Trước dữ liệu thật cần mã lượt gửi trong DB, giới hạn tốc độ, xoá EXIF. Claude chưa đọc được bản lưu (T70, T71).

## 2026-12-25 - T82: số trong lời kể triệu chứng không lọt vào ô huyết áp
- Nhánh: `t82-so-trong-loi-ke-khong-vao-o-huyet-ap`. Hai agy (`gemini-4-neon-medium`) làm cùng lúc theo brief `t82a` (sửa code) và `t82b` (viết test) trong `docs/giao-viec/`; Claude soát.
- Lỗi: `extractVitals4a("HA T: 118/74, đau ngực P: 150/90")` nhận 150/90 làm huyết áp tay phải, vì `unclearArmAt` chỉ cắt dòng mở đầu bằng "Tay ...". Sửa `lib/merge/viet-y-vitals-side.js`: dòng không mở đầu bằng "Tay" cũng bị cắt khi có nhãn tay KHÁC đứng sau lời kể (nhãn không đứng đúng chỗ); hai tay viết đúng (`HA T: 118/74, P: 122/78`, `HA T: 118/74 P: 122/78`, `HA: P: 110/70, T: 112/72`) không đổi.
- Test: `test/viet-y-so-trong-loi-ke.test.js` (8 ca) và sửa 1 ca cũ ở `test/viet-y-vitals-scope-side.test.js` (ca ghi hành vi lỗi từ T81). Với code cũ 3 ca đỏ, với code mới đạt hết.
- Còn lại (ghi bằng ca `todo`): nhịp tim đứng sau lời kể (`Nhịp tim T: 72, đau ngực P: 95`) vẫn nhận 95 là nhịp tim tay phải, vì "T:" đứng trước số nhịp tim trơ không được nhận là nhãn tay. Ngoài phạm vi T82 (chỉ huyết áp).
- Hướng cắt thận trọng: lời kể kiểu "sáng nay" đứng giữa hai tay (`HA T: 118/74 sáng nay P: 122/78`) sẽ để trống tay phải thay vì đoán.

## 2026-12-25 - T83: nhịp tim sau lời kể không lọt vào ô tay kia
- Nhánh: `t83-nhip-tim-sau-loi-ke`. Sửa nốt ca `todo` của T82: `extractVitals4a("Nhịp tim T: 72, đau ngực P: 95")` nhận 95 là nhịp tim tay phải, vì "P:" theo sau là số trơ nên không được nhận là nhãn tay.
- Sửa `lib/merge/viet-y-vitals-side.js` (`unclearArmAt`, nhánh dòng không mở đầu bằng "Tay"): thêm `NUM_MARK_RE` để "T: 72"/"P: 95" cũng được tính là nhãn tay khi quyết định cắt. Chỉ cắt khi nhãn tay kia đứng sau lời kể (không có dấu ngăn); các dòng hai tay viết đúng (dấu phẩy, `|`, đơn vị bpm, đảo thứ tự) đọc đủ như cũ.
- Test: ca `todo` ở `test/viet-y-so-trong-loi-ke.test.js` thành ca thật, thêm 2 ca bảo vệ (hai tay viết đúng, thứ tự đảo).
- Giữ nguyên hướng cắt thận trọng: `Nhịp tim T: 72 sáng nay P: 74` giờ cũng để trống tay phải, giống huyết áp.
- Giới hạn (reviewer ĐẠT, mất số theo hướng an toàn): hai tay viết cạnh nhau bằng chữ hoặc ký hiệu mà không có dấu ngăn (`Nhịp tim T: 72 lần P: 74 lần`, `... đều P: ...`, `... → P: ...`) cũng để trống tay phải, vì "lần", "đều", "→" không được coi là dấu ngăn. Có dấu phẩy, `|`, `;`, đơn vị bpm/mmHg thì đọc đủ. Nếu muốn đọc cả các dạng này, thêm chúng vào `ANCHOR_RE`.

## 2026-12-25 - T84: test trực tiếp cho các hàm đọc số đo, nhãn tham chiếu và nhiệt độ
- Nhánh: `t84-test-helper-doc-so-do-tham-chieu`. Agy (`gemini-4-neon-medium`) viết theo brief `t84` và `t84b` (sửa các ca còn lọt) trong `docs/giao-viec/`; Claude soát.
- Thêm 4 tệp test (42 ca, không đổi code sản phẩm): `test/viet-y-labeled-reference.test.js` và `...-more.test.js` (nhãn tham chiếu, `findReferenceHits`, `VALUE_RE`, `resolveKind`), `test/viet-y-measured-thermal.test.js` (`combineReadings`, `mergeMeasured`, `toThermal`), `test/viet-y-arm-text.test.js` (`normalizeArmLine`, `DROPPED`).
- Reviewer độc lập gây khoảng 60 lỗi cố ý trên bản sao: lần đầu 13 lỗi lọt (biên nhiệt độ 25/45, palm/sole, NFD, "nhịp tim T/P: 88/80", Natri/Kali/Canxi, ghép cặp khác dạng/đơn vị/cùng bên, số dính số, đơn vị ℃); sau khi bổ sung, tất cả đều bị test bắt (cả mmHg không có dấu gạch chéo).

## 2026-12-25 - T85: test trực tiếp cho cờ xét nghiệm, câu triệu chứng và hàm phụ của bộ đọc nháp
- Nhánh: `t85-test-helper-xet-nghiem-trieu-chung` (xếp chồng trên T84). Agy (`gemini-4-neon-medium`) viết theo brief `t85` trong `docs/giao-viec/`; Claude soát.
- Thêm 3 tệp test (31 ca, không đổi code sản phẩm): `test/lab-computed-flags.test.js` (`attachComputedLabFlags`), `test/symptom-phrase-speech.test.js` (`NEGATION_WORDS`, `isTextFaithful`, `normalizeSpeechText`, `prepareSpeechForAi`), `test/viet-y-draft-parser-helpers.test.js` (mẫu tiêu đề mục, `detectSubBucket`, mẫu bỏ dòng, `PI_MATCHERS`, mẫu ô không rõ).
- Reviewer độc lập gây 34 lỗi cố ý trên bản sao: 31 bị bắt; 3 lọt (tên riêng "Phế", "Mật", "Đởm" của kinh mạch và tiêu đề "Tiền sử") nên đã thêm ca, nay bị bắt.
- Ghi nhận hành vi thật có comment "Lưu ý": `normalizeSpeechText` không cắt khoảng trắng đầu/cuối; mục xét nghiệm có `flag` sẵn bị bỏ qua và tính lại.

## 2026-12-25 - T70: đăng nhập OAuth cho connector Claude
- Nhánh: `t70-oauth-connector`. Thư viện đã duyệt: better-auth 1.7.32, `@better-auth/mcp`, `@better-auth/cimd`, `@better-auth/oauth-provider`, `@modelcontextprotocol/server`, zod. Phần A do agy (`gemini-4-neon-medium`) viết, B1 agy Neon, B2 agent Claude (agy hết hạn mức); Claude soát, sửa, chạy thử.
- Tệp mới: `lib/oauth/{config,consent-policy,consent-guard,login-redirect}.js`, `lib/db/schema-oauth.js`, `lib/db/schema-oauth-token.js`, `app/.well-known/[...path]/route.js`, `app/oauth/dong-y/page.js`, `components/oauth/consent-form.js`, `scripts/tao-client-oauth-dev.mjs`, `docs/02-ky-thuat/2026-12-25-connector-oauth.md`, 4 tệp `test/oauth-*.test.js`. Sửa: `lib/auth.js`, `proxy.js`, `app/login/page.js`, `drizzle.config.js`, `lib/admin/{admin-queries,audit-persist,audit-merge}.js`, `components/admin/access-log-panel.js`.
- Chốt: chỉ nhận client CIMD từ `https://claude.ai` (redirect cùng origin), DCR tắt, `clientPrivileges` luôn từ chối, access token 15 phút, refresh 30 ngày dùng một lần; chỉ vai `doctor` được đồng ý, vai khác bị ép từ chối và ghi nhật ký "Connector Claude"; admin đổi vai/thu hồi phiên xoá token + consent.
- Claude sửa khi chạy thử: `package-lock.json` chưa đồng bộ; API tạo client bị `clientPrivileges` chặn cả đường admin nên script dev ghi thẳng `oauth_client` kèm liên kết tài nguyên `/api/mcp` (thiếu liên kết thì `invalid_target`); trang login cho về `http://localhost` khi thử Inspector.
- Reviewer nêu, đã sửa: chưa đăng nhập vẫn ghi được dòng nhật ký giả; CIMD chưa bắt `redirect_uris` cùng origin; liên kết OAuth quá 10 phút bị báo nhầm "sai mật khẩu"; script dev chỉ dựa vào `NODE_ENV`.
- Đã thử bằng script với PostgreSQL riêng: metadata `/.well-known`, bác sĩ tạo client qua HTTP bị 401, luồng authorize → /login → /oauth/dong-y → token (PKCE, JWT `aud` = `/api/mcp`), admin bị `access_denied`, từ chối không tạo consent, refresh cũ bị từ chối, thu hồi phiên xoá sạch token; trang đồng ý ở 360px.
- Còn lại: vai chỉ kiểm ở bước đồng ý (T71 phải kiểm lại vai của `sub` mỗi request); `seed-demo` đổi vai không xoá token; trang đồng ý chưa có `frame-ancestors`; chưa thử với Claude thật (T73, cần HTTPS công khai).

## 2026-12-25 - T86: test trực tiếp cho kiểu chữ trong xem trước Word và bộ lọc đường dẫn
- Nhánh: `t86-test-docx-run-style-safe-href`. Agy (`gemini-4-neon-medium`) viết theo brief `t86` trong `docs/giao-viec/`; Claude soát và tách một tệp vượt 200 dòng.
- Thêm 3 tệp test (17 ca, không đổi code sản phẩm): `test/word-preview-run-style.test.js` (hằng số, `round`, `hexColor`, `shadeColor`, `mergeRunProps`, `fontSizePx`, `fontFamilyCss`), `test/word-preview-run-css.test.js` (`runCss`), `test/word-preview-safe-href.test.js` (`safeHref`: `javascript:`, `data:`, `vbscript:`, viết hoa, khoảng trắng và ký tự điều khiển đầu chuỗi, tương đối).
- Reviewer độc lập: ĐẠT. 26 lỗi cố ý trên bản sao, bắt hết (một lỗi tưởng lọt là do lệnh sửa của reviewer viết sai).
- Ghi nhận hành vi thật có comment "Lưu ý": `safeHref` chỉ cho `http://` và `https://` (`mailto:` bị chặn; `https://` trơ không có host vẫn qua, không chạy được mã); `fontFamilyCss` gọi trực tiếp không lọc ký tự lạ, việc lọc nằm ở `mergeRunProps`; `runCss` trả đối tượng style của React.

## 2026-12-25 - T69: bản nháp HSBA từ Claude (bảng `hsba_draft`, tab duyệt, tự xoá khi duyệt)
- Nhánh: `t69-nhap-tu-claude`. Code do agy viết theo `docs/ke-hoach.md`: lõi server (`gemini-4-neon-medium`), hàm trình duyệt (`gemini-4-carbon-medium`), giao diện (`gemini-4-hydrogen-medium`), sửa vòng 1 (Carbon); vòng 3 do agent Claude (agy hết hạn mức). Claude soát, sửa, chạy thử.
- Tệp mới chính: `lib/db/schema-auth.js`, `lib/db/schema-temp.js` (bảng `hsba_draft` mã hoá, hết hạn 72 giờ), `lib/claude-draft/{draft-format,draft-line-filter,claude-rx-patterns,draft-queries,draft-service,client,accept-plan,draft-controller}.js`, `app/api/nhap-claude/route.js` (GET/PATCH/DELETE, không có POST/PUT: chỉ connector T71 được ghi), `hooks/use-claude-draft.js`, `hooks/use-just-approved.js`, `components/doctor/claude-draft-panel.js`, `docs/02-ky-thuat/dinh-dang-nhap-claude.md`, 8 tệp `test/claude-draft*.test.js`.
- Chốt với người dùng: ô bác sĩ đã có chữ thì giữ, bản Claude hiện thành đề xuất; tab vẫn còn sau khi đưa vào ("Đã đưa vào") tới khi duyệt/hết hạn; "Bỏ" xoá hẳn khỏi máy chủ. Duyệt bản nháp thì xoá cả nguồn tạm và nháp Claude.
- Bộ lọc khi lưu: giữ đủ khung 15 mục, Mục 1 lấy từ máy chủ, Mục 5/6 và "YBS kết luận" chỉ giữ dòng khung; bỏ dòng có thuốc kèm liều/tần suất, chẩn đoán, dòng giả tiêu đề mục, chữ Kirin/Hy Lạp lẫn chữ Latin, cặp dòng tách để lách; che SĐT/CCCD/email/họ tên; nhãn nguồn đổi thành ", Claude đọc".
- Reviewer trả lại 2 lần (đủ 3 vòng sửa): vòng 1 thuốc/chẩn đoán lọt vào Mục 6, dòng giả tiêu đề làm Word xếp nhầm mục, đề xuất Claude mất sau lần tự ghép kế tiếp; vòng 2 bộ chặn dùng chung bị mở rộng làm AI gộp xoá nhầm tiền sử/dị ứng (đã trả về như main, mẫu mới chỉ dùng cho nháp Claude).
- Đã thử bằng trình duyệt thật với PostgreSQL riêng: lưu nguồn → nháp Claude → tab hiện khi focus → đưa vào → tờ Word → duyệt (DB còn 0 dòng), Bỏ, 409 khi Claude ghi bản mới, hết hạn 72 giờ, màn 360px; `drizzle-kit push` chỉ thêm bảng `hsba_draft`.
- Còn lại: tên thuốc viết tắt/tách chữ ("Amlo 5mg"), chẩn đoán không nhãn ("Tăng huyết áp độ 2") còn lọt; dòng tiền sử có liều thuốc bị bỏ cả dòng; nháp ghi sau khi duyệt có thể nằm tới 72 giờ.

## 2026-12-25 - T87: test trực tiếp cho dựng đoạn văn và hình vẽ trong xem trước Word
- Nhánh: `t87-test-docx-paragraph-drawing` (xếp chồng trên T86). Agy (`gemini-4-neon-medium`) viết theo brief `t87`; agy hết hạn mức (lỗi 429) nên phần bổ sung `t87b` do một agent Claude làm; Claude soát.
- Thêm 4 tệp test (29 ca, không đổi code sản phẩm): `test/word-preview-paragraph.test.js` và `...-more.test.js` (`buildParagraph`: chữ, tab, liên kết kể cả lồng, căn lề, danh sách, hình neo), `test/word-preview-drawing.test.js` và `...-more.test.js` (`buildDrawing`: quy đổi EMU, vị trí, viền và bóng mặc định, thiếu kích thước).
- Reviewer độc lập: ĐẠT, nhưng 12 lỗi cố ý lọt trong 64; đã bổ sung 14 ca và gây lại, tất cả đều bị bắt.
- Ghi nhận hành vi thật có comment "Lưu ý": `buildDrawing` bỏ qua `wp:docPr` (không sinh `alt`, lớp render chịu trách nhiệm chống chèn thẻ); thiếu `cx/cy` thì ra 0x0 chứ không báo lỗi.

## 2026-12-28 - T92: tách `lib/merge/bare-drug-order.js` cho dưới 200 dòng (không đổi hành vi)
- Nhánh: `t92-tach-bare-drug-order`. Agy (`gemini-4-neon-medium`) làm theo brief `t92` trong `docs/giao-viec/`; Claude soát.
- `bare-drug-order.js` 198 → 161 dòng; các bảng dữ liệu thuần (tên thuốc, đuôi nhóm thuốc, tập động từ, regex hằng) chuyển nguyên văn sang `bare-drug-order-data.js` (54 dòng). Các export cũ giữ nguyên (`COMMON_DRUG_NAMES`, `DRUG_SUFFIXES` re-export), hai nơi import không phải sửa.
- Kiểm: so từng dòng bản cũ và bản mới (chỉ khác `export`, import, comment), reviewer độc lập ĐẠT, test các tệp liên quan và toàn bộ lint/test/build đạt.

## 2026-12-28 - T93: tách `lib/merge/providers.js` cho dưới 200 dòng (không đổi hành vi)
- Nhánh: `t93-tach-merge-providers` (xếp chồng trên T92). Agy (`gemini-4-neon-medium`) làm theo brief `t93`; Claude soát.
- `providers.js` 195 → 107 dòng. Hàm dùng chung `readMergeApiKey` và `mergeUpstreamError` sang `providers-shared.js` (22 dòng); `generateMergeWithGemini` sang `providers-gemini.js` (87 dòng). `providers.js` giữ `resolveMergeProvider`, `generateMergeWithClaude` và re-export `generateMergeWithGemini`, các nơi import cũ không phải sửa. Không có import vòng; `redirect: "error"`, header khóa API, timeout và thông báo lỗi giữ nguyên từng ký tự.
- Test duy nhất đổi: thêm hai tệp mới vào danh sách quét của `test/t64-symptom-service-and-merge.test.js`.
- Kiểm: so từng dòng bản cũ và bản mới (chỉ khác `export`, import, comment), reviewer độc lập ĐẠT, lint/test/build đạt.

## 2026-12-26 - T89: ẩn tên tệp, giữ "Cần chỉnh sửa", tải Word ổn định, route bọc lỗi, giới hạn giải nén
- Việc: theo góp ý soát repo (mục 1.2, 1.4, 1.5, 2.1, 2.3). Nhãn tệp trung tính "Tệp N · dung lượng" thay tên gốc ở ảnh chữ viết tay và phiếu XN; lưu nháp hoặc xoá hết chữ khi đang "Cần chỉnh sửa" vẫn giữ trạng thái đó (badge hiện giờ lưu); thu hồi URL tải Word sau 1 giây; `/api/cases`, `/api/cases/[id]`, `/api/soniox-key` lỗi bất ngờ trả 503 no-store câu cố định; giải nén mẫu Word kiểm kích thước khai báo và `maxOutputLength`.
- File: `lib/doctor-workspace-helpers.js`, `hooks/use-case-drafts.js`, `hooks/use-handwriting-ocr.js`, `hooks/use-word-export.js`, `components/doctor/handwriting-source.js`, `components/doctor/lab-source.js`, `lib/review/case-workflow.js`, `lib/word-export/ooxml-zip.js`, 3 route trên, `test/case-workflow.test.js`, `test/t89-an-ten-tep-va-trang-thai.test.js`, brief `docs/giao-viec/t89-an-ten-tep-va-trang-thai.md`.
- Kiểm: lint 0, test và build đạt; reviewer ĐẠT (đã sửa 2 mục nhẹ).
- Còn lại: trình duyệt vẫn gửi tên tệp gốc trong multipart về server của mình (server không đọc/lưu); có thể đổi tên khi append ở việc sau.

## 2026-12-26 - T90: ghi âm Live không treo khi kết nối, có nút Huỷ kết nối
- Việc: theo góp ý soát repo (mục 2.2). Chờ quyền micro và WebSocket CONNECTING mỗi bước tối đa 15 giây, quá hạn thì báo câu cố định và dọn track/socket; quyền micro đến muộn bị tắt ngay; nút "Huỷ kết nối" (cao 44px) chỉ hiện lúc đang kết nối, huỷ không hiện lỗi đỏ; nút Bắt đầu/Dừng/Điền mẫu thêm `min-h-11`.
- File: `lib/soniox/constants.js`, `lib/soniox/live-client.js`, `lib/soniox/live-client-helpers.js`, `hooks/use-soniox-recorder.js`, `components/doctor/speech-source.js`, `components/doctor/speech-source-helpers.js` (mới), `components/doctor/sources-grid.js`, `test/t90-ghi-am-khong-treo.test.js`, brief `docs/giao-viec/t90-ghi-am-khong-treo.md`.
- Kiểm: lint 0, test và build đạt; reviewer ĐẠT (đã sửa test dễ chập chờn và chiều cao nút).
- Còn lại: hook React chỉ kiểm tĩnh (dự án chưa có thư viện test React); chưa thử hộp xin quyền micro thật trên trình duyệt.

## 2026-12-28 - T71: MCP route `/api/mcp` và 6 công cụ cho connector Claude
- Việc: `app/api/mcp/route.js` chỉ POST, bọc `requireMcpAuth` (token JWT của T70, `aud` = `/api/mcp`), mỗi request đọc lại vai `doctor` từ DB, mọi phản hồi `no-store`. 6 công cụ (`danh_sach_ca`, `lay_anh_ghi_chu`, `lay_phieu_xet_nghiem`, `lay_loi_thoai`, `lay_khung_hsba`, `ghi_nhap_hsba`) chạy chung `lib/mcp/guard.js`: vai → scope → 60 lần/10 phút → mã ca của chính bác sĩ → ghi `mcp_call` (chỉ metadata, giữ 30 ngày, dọn cả trong `temp:purge`). Ghi nháp chỉ qua `saveClaudeDraft` của T69. Không trả tên tệp, không có công cụ duyệt/xoá. Thêm `scripts/thu-mcp.mjs` để thử bằng token.
- File: `app/api/mcp/route.js`, `lib/mcp/*` (guard, call-log, content-blocks, rate-limit, scopes, server, tools/*), `lib/db/schema-mcp.js`, `lib/db/schema.js`, `lib/claude-draft/draft-service.js` (export hằng giới hạn), `scripts/xoa-nguon-tam.mjs`, `scripts/thu-mcp.mjs`, `test/mcp-*.test.js`, `docs/02-ky-thuat/connector-mcp-cong-cu.md`, `docs/02-ky-thuat/2026-12-25-connector-oauth.md`.
- Kiểm: lint 0, test và build đạt; reviewer ĐẠT; chạy thử đầu-cuối trên Postgres thử + OAuth thật (bacsi1): đủ 6 công cụ, CA-004 bị từ chối và ghi `forbidden`, ảnh không lộ tên tệp, dòng kê liều bị bỏ, bác sĩ thấy nháp trên web, log server không có nội dung; `temp:purge` chỉ xoá `mcp_call` quá 30 ngày.
- Còn lại: chưa thử với MCP Inspector/Claude thật (T73) — client phải hỗ trợ giao thức 2026-07-28 (header `Mcp-Method`/`Mcp-Name`), nếu không thì đổi `legacy` sang `"stateless"`. Trang chính chưa đọc `?ca=…&tab=claude`. Chưa biết Claude có đọc khối PDF không.

## 2026-12-28 - T91a: hỏi xác nhận ngay trên trang, chế độ nháp về mặc định khi đổi ca, build sạch cảnh báo mẫu Word
- Việc: theo góp ý soát repo (mục 2.4, 3.2, 4.1). Bỏ `window.confirm` ở 4 chỗ (gộp lại khi nháp đang tạm dừng, chạy chuỗi agent, chốt khi còn mục chưa chọn, ghép lại từ đầu), thay bằng hộp hỏi trong trang có nút "Tiếp tục"/"Giữ nguyên" cao 44px, Esc, trả tiêu điểm; câu hỏi gắn mã ca, đổi ca hoặc khoá hồ sơ thì ẩn; câu hỏi đổi lúc bấm Tiếp tục thì hỏi lại. Chế độ nháp gắn mã ca, đổi ca (kể cả quay lại ca cũ) về "auto". Đọc mẫu Word bằng đường dẫn cố định + `outputFileTracingIncludes` cho `/api/mau-word`, `/api/xuat-word`: build hết cảnh báo Turbopack, mẫu vẫn được đóng gói.
- File: `components/doctor/inline-confirm.js`, `hooks/use-inline-confirm.js`, `hooks/use-toast-message.js`, `lib/review/confirm-questions.js`, `lib/auto-draft/draft-mode.js` (mới); `components/doctor/doctor-workspace.js`, `components/doctor/merge-panel.js`, `hooks/use-auto-draft.js`, `lib/word-export/docx-builder.js`, `lib/word-preview/template-parts.js`, `next.config.mjs`, `test/agent-run-ui-edge.test.js`, `test/t91a-xac-nhan-tai-cho.test.js`, brief `docs/giao-viec/t91a-xac-nhan-tai-cho-va-reset-che-do.md`.
- Kiểm: lint 0, test và build đạt; reviewer 2 vòng, vòng 2 ĐẠT.
- Còn lại: chưa thử hộp hỏi bằng mắt trên trình duyệt; mục 3.1 (nút 44px các chỗ khác) để T91b sau khi #103/#104 merge.

## 2026-12-28 - T94: tách `lib/merge/viet-y-draft-composer.js` cho dưới 200 dòng (không đổi hành vi)
- Nhánh: `t94-tach-viet-y-draft-composer`. Agy (`gemini-4-neon-medium`) làm theo brief `t94`; Claude soát.
- `viet-y-draft-composer.js` 190 → 65 dòng; ba hàm dựng mục 1, 3, 4 (`buildSection1Lines`, `buildSection3Lines`, `buildSection4Lines`) cùng hàm phụ chuyển nguyên văn sang `viet-y-draft-sections.js` (130 dòng). `composeVietYDraft` giữ nguyên export, sáu nơi import cũ không phải sửa; không import vòng.
- Kiểm: so từng dòng bản cũ và bản mới (chỉ khác `export`, import, comment), reviewer độc lập ĐẠT, `node --test test/viet-y-*.test.js` 946 ca đạt, lint/test/build đạt.

## 2026-12-28 - T95: tách `lib/admin/admin-queries.js` cho dưới 200 dòng (không đổi hành vi)
- Nhánh: `t95-tach-admin-queries` (xếp chồng trên T94). Agy (`gemini-4-neon-medium`) làm theo brief `t95`; Claude soát.
- `admin-queries.js` 190 → 116 dòng. `insertManagedUser` cùng hàm phụ `isUniqueViolation` chuyển nguyên văn sang `admin-user-mutations.js` (83 dòng) và được re-export từ `admin-queries.js`, nên `admin-service.js` (tải lười) và `audit-queries.js` không phải sửa. Truy vấn Drizzle, thứ tự trong giao dịch, mã lỗi 409 và việc băm mật khẩu giữ nguyên; mật khẩu và băm mật khẩu không bị trả ra hay ghi log.
- Cố ý để lại ở `admin-queries.js`: `updateManagedUserRole`, `revokeManagedUserSessions`, `deleteUserOAuthRecords`, vì `test/oauth-cau-hinh-chat.test.js` đọc tĩnh tệp này để kiểm ba hàm đó và việc tách phải không sửa test. Muốn tách hết thì cần việc riêng sửa test.
- Kiểm: so từng dòng bản cũ và bản mới, reviewer độc lập ĐẠT, `node --test test/admin-*.test.js` và hai test OAuth đọc tĩnh (73 ca) đạt, lint/test/build đạt.

## 2026-12-28 - T91b + T91c: nút bấm cao 44px (`min-h-11`) ở khối nguồn và khối nháp/duyệt
- Việc: theo góp ý soát repo mục 3.1. Agy (`gemini-4-carbon-medium`) làm theo brief `t91b` và `t91c`; Claude soát và sửa test.
- File T91b: `components/doctor/lab-source.js`, `handwriting-source.js`, `handwriting-note-bar.js`, `handwriting-review-hint.js`, `lab-results-panel.js`; test `test/t91b-nut-44px-khoi-nguon.test.js`.
- File T91c: `components/doctor/speech-export-tools.js`, `doctor-note-source.js`, `draft-offer.js`, `review-panel.js`; test `test/t91c-nut-44px-khoi-nhap-duyet.test.js`.
- Chỉ đổi class chiều cao; chữ, `onClick`, `disabled`, màu giữ nguyên. Các hàng nhiều nút đều có `flex-wrap`, không tràn ở 360px.
- Kiểm: reviewer độc lập T91c ĐẠT; T91b trả lại 1 lần vì test bỏ sót `min-h-11` chỉ nằm trong một nhánh `? :`, đã sửa cả hai test (bỏ phần `${…}` khi đọc className) và thử làm hỏng thì test báo lỗi; lint/test/build đạt.

## 2026-12-28 - T88 (thu gọn): bộ lọc nháp Claude chỉ chặn thêm, chống treo với dòng số dài
- Việc: người dùng chọn "chỉ chặn thêm, không nới". Bản T88 cũ (nhánh `t88-loc-nhap-claude-chat-hon`) dừng sau 3 vòng vì còn lọt liều thuốc, không đưa lên. Bản này chỉ thêm điều kiện bỏ dòng.
- File: mới `lib/claude-draft/claude-extra-block.js`; sửa `draft-line-filter.js` (tách `filterSingleLineBase`, `isJoinedPairBlockedBase`, thêm `isExtraBlockedLine`), `draft-format.js` (luật cũ từng dòng → soát cặp như main → bỏ dòng T88 → soát cặp lần nữa), `claude-rx-patterns.js` (export `DISEASE_NAMES`, thêm `(?<!\d)` ở 2 regex liều); test `test/claude-draft-chan-them.test.js`, `test/claude-draft-chan-them-cap.test.js`; tài liệu `docs/02-ky-thuat/dinh-dang-nhap-claude.md`; brief `t88-chan-them-nhap-claude.md`, `t88-vong-sua-1.md`.
- Chặn thêm: nhãn KL/CĐ/TD/Xử trí/Δ (kể cả viết tắt), suy đoán + tên bệnh, "nay/hiện bị…", động từ chỉnh thuốc + tên thuốc, liều dạng khác sau tên thuốc.
- Kiểm: agy (`gemini-4-carbon-medium`) sửa vòng 1; reviewer vòng 1 trả lại (soát cặp lọt dòng), vòng 2 ĐẠT: 791 ca mẫu + 30 000 bản nháp ngẫu nhiên không dòng nào nhánh giữ mà main bỏ; 2 regex liều cho kết quả y hệt trên 200 000 chuỗi; dòng 60 000 chữ số từ 17,6 s còn 33 ms. Lint/test/build đạt.
- Còn lại (bỏ nhầm theo hướng an toàn): `TD huyết áp tại nhà`, `T/d nhiệt độ`, `Có t/d phụ`, `Tự ngưng amlodipin 1 tuần nay`, `Đã uống paracetamol x 2 lần`, `Dị ứng amoxicillin 2 lần`, `Metformin 2019`, `CĐ hình ảnh: chưa làm`, `Chưa được xử trí ở tuyến trước`. Một số dạng kê/chỉnh thuốc khác (`Kê amoxicillin`, `Duy trì amlodipin`, `Amoxicillin bid`) cả main và nhánh vẫn giữ, để việc sau.

## 2026-12-28 - T96: tách `lib/agents/orchestrator.js` cho dưới 200 dòng (không đổi hành vi)
- Nhánh: `t96-tach-orchestrator`. Agy (`gemini-4-neon-medium`) làm theo brief `t96`; Claude soát.
- `orchestrator.js` 193 → 89 dòng. `MAX_RETRIES`, `createTaggedError`, `isRetryableError`, `invokeWithTimeout`, `executeStep` chuyển nguyên văn sang `orchestrator-step.js` (108 dòng); `runAgentChain` và export cũ giữ nguyên, `agent-run-service.js` và test không sửa.
- Kiểm: so từng dòng cũ–mới (chỉ khác export/import/comment), reviewer độc lập ĐẠT, `node --test test/orchestrator*.test.js test/agent-*.test.js` 194 ca đạt, lint/test/build đạt.

## 2026-12-28 - T97: tách `lib/word-export/viet-y-pi-segments.js` cho dưới 200 dòng (không đổi hành vi)
- Nhánh: `t97-tach-viet-y-pi-segments` (xếp chồng trên T96). Agy (`gemini-4-neon-medium`) làm theo brief `t97`; Claude soát.
- `viet-y-pi-segments.js` 188 → 84 dòng. Phần đọc 5 cột (`parsePiSegmentColumns`, `parsePipedSegment`, `parseUnpipedSegment`, các regex nhãn cột) chuyển nguyên văn sang `viet-y-pi-columns.js` (111 dòng); `SIDE_TOKEN` và `LEADING_PARENS_RE` định nghĩa một chỗ ở tệp mới, tệp cũ import. `parsePiSegmentColumns` vẫn lấy được từ `viet-y-pi-segments.js` nên `viet-y-draft-parser.js` không sửa.
- Kiểm: so từng dòng cũ–mới (chỉ khác export/import/comment), reviewer độc lập ĐẠT, `node --test test/viet-y-*.test.js test/word-export*.test.js` 961 ca đạt, lint/test/build đạt.

## 2026-12-28 - T74: trang chính mở đúng ca và tab Claude từ đường dẫn `/?ca=CA-001&tab=claude`
- Việc: đường dẫn `ghi_nhap_hsba` (T71) trả về giờ mở đúng ca và tab "Nháp từ Claude". Chỉ nhận mã ca khớp `^CA-\d{3,6}$` và có trong danh sách ca bác sĩ được xem; sai thì bỏ qua âm thầm, không lộ ca có tồn tại. Chỉ lần mở đầu; đổi ca vẫn về chế độ auto.
- File: mới `lib/doctor-initial-view.js` (`pickInitialView`, `pickInitialCaseId`, `pickInitialDraftMode`); sửa `app/page.js` (`searchParams` là Promise, `await` trong `HomeContent`), `components/doctor/doctor-workspace.js`, `components/doctor/merge-panel.js`, `hooks/use-case-drafts.js`; test `test/t74-mo-ca-tu-duong-dan.test.js`, nới regex `test/t91a-xac-nhan-tai-cho.test.js` cho dạng `useState(() => ...)`; `docs/02-ky-thuat/connector-mcp-cong-cu.md`; brief `docs/giao-viec/t74-mo-ca-tu-duong-dan.md`.
- Kiểm: agy (`gemini-4-carbon-medium`) viết theo brief (lần 1 bị chặn đọc `node_modules` qua junction, chạy lại); reviewer độc lập ĐẠT (đã thêm ca `__proto__`, `constructor`, object vào test; siết lại regex test T91a); lint/test/build đạt.
- Còn lại: chưa đăng nhập thì vẫn chuyển `/login` và mất tham số.


## 2026-12-28 - T99: test trực tiếp cho `lib/agents/orchestrator-step.js`
- Nhánh: `t99-test-orchestrator-step`. Agent Claude (sonnet) viết test vì hạn mức tuần của agy còn 20%; Claude soát. Chỉ thêm `test/orchestrator-step.test.js` (199 dòng, 14 test), không sửa code sản phẩm.
- Kiểm `createTaggedError` và `executeStep`: thành công, thiếu agent, đầu vào/ra sai hợp đồng (không rò giá trị), retry đúng 1 lần cho 429/5xx/NETWORK/TimeoutError và không retry lỗi khác, timeout từng bước (dùng `t.mock.timers`, không chờ thật), hủy tổng, `step` không chứa nội dung khám.
- Kiểm: reviewer độc lập ĐẠT; tự gây 16 lỗi cố ý, test bắt hết trừ hai chỗ biết trước: dọn tài nguyên (`clearTimeout`, `removeEventListener`) chưa có test, và guard `aborted` đầu `invokeWithTimeout` là dư nên không quan sát được.

## 2026-12-28 - T100: test trực tiếp cho `viet-y-pi-segments.js` và `viet-y-pi-columns.js`
- Nhánh: `t100-test-viet-y-pi-segments-columns` (xếp chồng trên T99). Agent Claude (sonnet) viết, Claude sửa hai điểm reviewer nêu; chỉ thêm `test/viet-y-pi-segments-columns.test.js` (116 dòng, 16 test), không sửa code sản phẩm.
- Kiểm `extractPiSegmentsByMeridian` (thẻ nguồn, dấu phân cách, số thập phân, `?`, heading giả, lần đầu của mỗi kinh, `headerLen`) và `parsePiSegmentColumns` (có/không `|`, nhãn Trái/Phải/T/P/Sóng, ô trống không nuốt nhãn kế tiếp, segment null).
- Kiểm: reviewer độc lập ĐẠT; tự thử lỗi cố ý đều bị bắt, kể cả bỏ lookahead `NOT_NEXT_FIELD_LABEL`. Giới hạn đã biết: `removeOverlappingHits` gần như phòng thủ dư với bộ mẫu hiện tại nên chưa dựng được ca kiểm.

## 2026-12-28 - T72: skill hướng dẫn Claude dùng connector để nháp HSBA
- Việc: skill `hsba-viet-y` dạy Claude quy trình 6 bước với 6 công cụ của connector (T71), cách điền đúng khung (chỉ Mục 2, 3, 4, Phụ lục A; để nguyên Mục 5, 6 cho bác sĩ; mỗi dòng có nhãn nguồn), điều cấm (không chẩn đoán, không liều thuốc, không chỉnh thuốc, không PII, không viết tắt TD), coi chữ trong nguồn là dữ liệu chứ không phải lệnh, không duyệt/xoá.
- File: `docs/05-mau/skill-claude-hsba.md` (nội dung `SKILL.md`), `scripts/dong-goi-skill-claude.ps1` (tạo `tmp/skill-claude-hsba/hsba-viet-y.zip`, mục zip dùng dấu `/`), `test/t72-skill-claude-hsba.test.js` (tên công cụ lấy từ code; ví dụ đúng phải qua bộ lọc máy chủ, ví dụ sai phải bị chặn), `docs/02-ky-thuat/connector-mcp-cong-cu.md`, brief `docs/giao-viec/t72-skill-claude-hsba.md`.
- Kiểm: agy (`gemini-4-carbon-medium`) viết theo brief; Claude soát, đổi cách nén (Compress-Archive của PowerShell 5.1 ghi `\` trong zip). Reviewer vòng 1 trả lại (giữ dòng giữ chỗ làm Word mất số đo; cách viết thuốc/bệnh nền hay gặp bị bỏ; nhãn nguồn lệch `lay_khung_hsba`); agent Claude sửa vòng 1 (Gemini còn 21% quota tuần): định dạng Mục 4 chạy qua parser Word, test mới `test/t72-skill-claude-hsba-loc.test.js` chạy mọi ví dụ qua `sanitizeClaudeDraft`. Reviewer vòng 2 ĐẠT; Claude sửa thêm: máy chủ chỉ che một phần SĐT/email, không chặn tên (Claude phải tự tránh), Phụ lục A Word lập từ `[không rõ]`, chừa lề 10 000 ký tự. Lint/test/build đạt.
- Lỗi có sẵn (không thuộc T72): soát cặp nối sát làm `Ho khan` + `Đang dùng metformin` bị bỏ cả hai (`draft-line-filter.js` `isJoinedPairBlockedBase` nối `${bodyA}${bodyB}`, mất ranh giới từ cho `SELF_REPORT_PATTERN`). Skill dặn đặt dấu chấm cuối dòng để tránh; sửa bộ lọc là nới, cần người dùng quyết.
- Còn lại: chưa tải lên Claude thật (T73).

## 2026-12-28 - T102: tách 4 tệp sát 200 dòng (không đổi hành vi)
- Nhánh: `t102-tach-4-tep-sat-200`. Hai agent Claude (sonnet) làm vì hạn mức tuần của agy còn 20%; Claude soát, trả hai chỗ gộp dòng về nguyên văn.
- `lib/soniox/live-client.js` 196 → 167 (thêm `live-client-socket.js`: gắn handler WebSocket); `hooks/use-lab-ocr.js` 195 → 173 (thêm `use-lab-redacted.js`: checkbox "đã che họ tên/SĐT"); `hooks/use-temp-sources.js` 196 → 173 (thêm `temp-sources-patches.js`: hàm dựng patch trạng thái); `lib/agents/agent-run-service.js` 191 → 167 (thêm `agent-run-preconditions.js`: bước kiểm điều kiện và ghi `recordRun`). Export của bốn tệp gốc giữ nguyên, các test đọc tĩnh không sửa.
- Kiểm: reviewer độc lập ĐẠT về tương đương hành vi (thứ tự effect, deps, ref, thứ tự thông báo lỗi), 301 test liên quan đạt, lint sạch. Hai hook không có test chạy thật nên phần này dựa vào soát code và test tĩnh.

## 2026-12-28 - T103: bộ lọc nháp Claude chặn thêm (chỉ chặn thêm, không nới)
- Nhánh: `t103-loc-nhap-claude-chan-them` (xếp chồng trên T102). Agent Claude (sonnet) làm; reviewer độc lập kiểm tính chất tập con.
- Mẫu mới ở `lib/claude-draft/claude-extra-block-more.js` (108 dòng): kê/chỉnh thuốc (Kê, Cho, Nâng, Hạ, Bỏ, Thay, Duy trì, Tiếp tục, Khởi động + tên thuốc, "Kháng sinh X" đầu dòng), liều (số chữ + trăm/nghìn, q8h/bid/tid/qd/prn, cách N giờ, hàm lượng, xịt N nhát, ×N, số + gói/chai/giọt..., "khi sốt/đau"), nhãn chẩn đoán (Đánh giá:, Nhận định:, Kết quả: + bệnh, CĐSB/CĐXĐ/CĐPB, Tdõi, mũi tên + bệnh/thuốc, Không/Chưa loại trừ, Bệnh cảnh). `claude-extra-block.js` giữ logic T88 (đổi tên `isClaudeExtraBlockedT88`) và gọi thêm mẫu T103.
- Sửa ngoài brief, có lý do: `draft-line-filter.js` và `draft-format.js` (thêm bước 4 chạy SAU bước T88, tham số `t88Only`). Nếu gắn T103 vào cùng bước với T88 thì bước xét cặp 2 dòng làm bản mới giữ dòng mà bản cũ đã bỏ (fuzz ban đầu: 150/4000). Luật cũ không đổi.
- Kiểm: reviewer độc lập ĐẠT. Tập con: fuzz T88 gốc 24.000 văn bản + fuzz riêng 24.000 văn bản, 0 trường hợp mới giữ dòng mà cũ đã bỏ; 28 dạng trong brief đều bị bỏ; ví dụ đúng của skill T72 và khoảng 125 câu vô hại được giữ; không có dấu hiệu ReDoS (dòng 60.000 ký tự).
- Giới hạn đã biết (nhẹ, ghi để làm sau): chặn nhầm "Đau cách 2 giờ", "Ăn cách 3 giờ", "Đánh giá: đau 5/10"; chưa chặn "Amoxicillin một gam", "Thuốc ho Bisolvon 2 lần", "b.i.d", "mỗi 8 giờ", nhãn "Đánh giá:" đứng một mình. Ký tự tàng hình (U+200B, `_`) lách được cả T88 lẫn T103: nên loại ở bước chuẩn hóa chung ở việc riêng.



## 2026-12-29 - T111: test trực tiếp cho `measure-line.js`, `measure-cell-map.js`, `agent-run-preconditions.js`
- Việc: thêm `test/word-preview-measure-line-cell-map.test.js` (197 dòng) và `test/agent-run-preconditions.test.js` (170 dòng), 34 test; không sửa code sản phẩm. Phủ `readRowLine`/`writeTempLine`/`writePiLine`, ánh xạ 3+40 ô, `checkChainPayloadSupport`, `checkLiveConfig`, `safeRecordRun` (ném đồng bộ và Promise bị từ chối đều không làm vỡ luồng).
- Kiểm: agy viết; lint, build, test đạt (chỉ lỗi `.git` của worktree); reviewer độc lập ĐẠT có điều kiện, đã thêm test cho 3 đột biến sống sót (tách theo `=`, nhãn không giá trị, cột ghi chú); tệp đo rút từ 203 xuống 197 dòng.

## 2026-12-29 - T114: nút "Soạn nháp bằng FPT (thử)" trong Khu vực cho Claude
- Việc: thử FPT thay Claude cho phần soạn bản nháp HSBA (người dùng duyệt hướng A). Bấm nút -> `POST /api/nhap-fpt` -> kiểm quyền ca bằng `getCaseForUser` -> đọc nguồn kho tạm của chính bác sĩ (lời thoại, ảnh ghi chú, ảnh phiếu xét nghiệm; PDF bỏ qua và ghi cảnh báo) -> gửi FPT (`FPT_LLM_*`) cùng khung và quy tắc skill -> ghi qua ĐÚNG `saveClaudeDraft` (che PII, lọc dòng không an toàn, lưu `hsba_draft` tối đa 72 giờ) -> hiện ở tab "Nháp từ Claude". Connector Claude, OCR FPT (T106) và bộ lọc nháp không đổi.
- File: `lib/fpt-draft/*` (cờ, gọi FPT, lời nhắc, phân tích JSON, đọc nguồn, giới hạn lượt, service, xử lý request), `app/api/nhap-fpt/route.js`, `components/doctor/fpt-draft-button.js`, `claude-chrome-header.js` (tách từ panel), `hooks/use-fpt-draft.js`, `lib/claude-draft/fpt-compose-client.js`, `refresh-event.js`, `hooks/use-claude-draft.js` (nghe tín hiệu tải lại); chỉ thêm `export` ở `lib/ocr/providers/fpt-llm.js` và `lib/mcp/tools/lay-khung-hsba.js`. Cờ `FPT_DRAFT_ENABLED` (mặc định tắt), `.env.example`, `docs/04-van-hanh/trien-khai-vps.md`; test `test/t114-*.test.js` (46 test, fetch giả, không gọi FPT thật).
- Kiểm: lint, build, test đạt (chỉ lỗi `.git` của worktree); reviewer độc lập ĐẠT (không lỗi nặng); gây lỗi cố ý, test đỏ khi: bỏ kiểm quyền, bỏ cờ, bỏ lọc, lộ nội dung trong lỗi, quên trả lượt, bỏ CSRF, bỏ thoát dấu `<>`, bỏ nhãn FPT, gửi PDF, bỏ giới hạn tần suất/dung lượng/theo chuyển hướng/cắt lời thoại.
- Chưa làm/đáng biết: chưa gọi FPT thật (chưa rõ Qwen tuân thủ JSON và khung đến đâu; chữ không đúng khung bị `saveClaudeDraft` từ chối, trả 502 câu chung); giới hạn 6 ảnh, 12 MB, 6 lượt/10 phút do tự chọn và nằm trong bộ nhớ tiến trình; lượt bị tính cả khi ca chưa có nguồn (400); máy chủ không kiểm ca đã khóa (chỉ giao diện khóa nút), giống `ghi_nhap_hsba` của Claude; chỉ dùng dữ liệu giả.

## 2026-12-28 - T104: giữ ca/tab khi chưa đăng nhập mà mở `/?ca=...&tab=claude`
- Nhánh: `t104-giu-tham-so-khi-chuyen-login` (xếp chồng trên T103). Agent Claude (sonnet) làm; reviewer độc lập tấn công open redirect.
- Mới `lib/auth/safe-next-path.js`: `sanitizeNextPath` chỉ nhận đường dẫn tương đối ASCII bắt đầu đúng một "/", cấm dấu `\` và `%` ở mọi vị trí, cấm "//", kiểm lại origin và pathname sau chuẩn hóa dấu chấm, chặn /login, /api, /_next (không phân biệt hoa thường), bỏ hash, tối đa 300 ký tự; `buildLoginPath` dựng `/login?next=...` (next là "/" thì giữ `/login` trơn).
- `proxy.js`: chưa có cookie thì chuyển `/login?next=<đường dẫn đã lọc>` (riêng `/oauth/...` vẫn `/login` trơn để luồng OAuth giữ nguyên 100%). `app/page.js`: khi phiên hết hạn thì dựng next từ `buildReturnPath`, chỉ giữ `ca` đúng mẫu `CA-` + 3 đến 6 chữ số và `tab=claude`. `app/login/page.js`: đăng nhập thường xong thì chuyển tới `next` đã lọc, luồng OAuth không đổi.
- Kiểm: reviewer độc lập ĐẠT, 99 chuỗi tấn công không chuỗi nào ra ngoài origin hay vào /login, /api, /_next; 6 lỗi cố ý đều bị test bắt; test mới 9 ca, các test T74, OAuth và đọc tĩnh đạt.
- Giới hạn đã biết (nhẹ): `next` có ký tự `%` mã hóa hợp lệ (ví dụ `/a%20b`) bị đưa về "/"; với `ca=CA-xxx` không ảnh hưởng. Chưa thử trên trình duyệt thật.

## 2026-12-29 - T112: test trực tiếp cho `viet-y-draft-sections.js` và công cụ MCP `ghi-nhap-hsba.js`, `danh-sach-ca.js`
- Việc: thêm `test/viet-y-draft-sections.test.js` (195 dòng) và `test/mcp-tools-ghi-nhap-danh-sach.test.js` (175 dòng), 18 test; không sửa code sản phẩm. Công cụ MCP: kiểm quyền (ca của bác sĩ khác, ca không tồn tại, admin, chưa đăng nhập, thiếu scope), đầu vào sai kiểu, đầu ra không rò lời thoại hay ca người khác; dùng kho giả trong bộ nhớ, không ghi đĩa.
- Kiểm: agy viết; lint, build, test đạt (chỉ lỗi `.git` của worktree); reviewer độc lập tìm 1 lỗi nặng: mốc hết hạn cố định `2026-12-31` làm test đỏ sau ngày đó (đã đổi sang `2099-01-01`, thử tua đồng hồ +30 ngày vẫn đạt). 40 đột biến toán tử: 0 sống sót.
- Còn lại (nhẹ, chưa khóa): nhánh "lời thoại chưa" và phiếu XN có của `danh-sach-ca`; nhánh `removed` của `ghi-nhap-hsba` (đã có test cũ); vài nhánh của `viet-y-draft-sections` (ngưỡng `>= 5` dòng lưu ý thẻ máy, huyết áp chung, dòng tham chiếu palm/sole/spo2).

## 2026-12-28 - T106: thêm nhà cung cấp `fpt-llm` cho đọc chữ viết tay và phiếu xét nghiệm
- Nhánh: `t106-thu-fpt-llm`. Bước 0 (người dùng tự chạy với ảnh giả): đạt 10/10 ý ở cả 2 ảnh. Bước 1: agent Claude viết code.
- File: `lib/ocr/providers/fpt-llm.js` (mới), `lib/ocr/providers/index.js`, `lib/ocr/constants.js`, `lib/labs/constants.js`, `lib/labs/lab-service.js`, `lib/merge/providers.js` (`fpt-llm` chuyển sang claude), `.env.example`, `test/t106-fpt-llm-provider.test.js`, `docs/04-van-hanh/`, brief `docs/giao-viec/t106-thu-fpt-llm.md`.
- Còn lại: chưa xác nhận gói miễn phí và điều khoản dữ liệu (chỉ dùng dữ liệu giả); chưa đọc PDF; chỉ thử bằng ảnh giả chữ in, chưa thử chữ viết tay thật hay ảnh chụp; code web chưa gọi FPT thật; gộp hồ sơ chưa dùng FPT.

## 2026-12-29 - T110: test trực tiếp cho `docx-styles.js` và `docx-table.js` (bản xem trước Word)
- Việc: thêm `test/word-preview-docx-styles.test.js` (178 dòng) và `test/word-preview-docx-table.test.js` (194 dòng), 14 test; không sửa code sản phẩm. Phủ kế thừa style, đánh số đa cấp, cột/lề/căn bảng, gộp ngang dọc, viền, ô đệm `gridBefore`.
- Kiểm: agy (gemini-4-neon-medium) viết; lint, build, test đạt (chỉ lỗi `.git` của worktree); reviewer độc lập ĐẠT, chỉ ra 2 lỗ hổng, đã thêm test cho `vMerge` khác cột (đột biến bị bắt). 41 đột biến tự động: chỉ còn 1 sống sót.
- Còn lại: dòng `total > 0 && target !== total` của `docx-table.js` chưa khóa vì bảng theo % không có `tblGrid` cho `width: 0px` (hành vi trông như lỗi, không khóa bằng test; nên xem lại ở việc riêng).

## 2026-12-28 - T107: chặn thêm các dạng liều/chẩn đoán còn lọt ở bộ lọc nháp Claude (chỉ chặn thêm)
- Nhánh: `t107-chan-them-lieu-chan-doan-con-lot`. Agy (`gemini-4-neon-medium`) làm theo brief `t107`; Claude soát. Chỉ sửa `lib/claude-draft/claude-extra-block-more.js` (108 → 158 dòng, chỉ THÊM mẫu `OR`, không sửa mẫu T103) và thêm `test/t107-chan-them-con-lot.test.js` (133 dòng).
- Mẫu mới: đơn vị `gam` sau tên thuốc; số lần dùng ("N lần") sau biệt dược trong `EXTRA_DRUGS` (Bisolvon, Smecta...); viết tắt tần suất có dấu chấm (`b.i.d`, `t.i.d`, `q.i.d`, `q.d`, `q.8h`); khoảng cách giờ ("mỗi 8 giờ", "8 giờ/lần", "mỗi 6-8 giờ") CHỈ khi dòng có tên thuốc; nhãn nhóm thuốc có tiền tố gạch/sao/số ("- - Kháng sinh amoxicillin", "1) Hạ sốt paracetamol"); nhãn "Đánh giá:" và "Nhận định:" đứng một mình.
- Kiểm: reviewer độc lập ĐẠT. 80 câu cần chặn đều bị bỏ; 108 câu vô hại được giữ (kể cả 55 dòng ví dụ của skill T72); không ReDoS (dòng 60.000 ký tự dưới 10 ms); 94 test liên quan đạt.
- Chặn nhầm mới (nhẹ, theo hướng an toàn): "Dùng Bisolvon 2 lần trong tuần qua", "Dùng Smecta hôm nay 2 lần" (mẫu chưa phân biệt kiểu kê với kiểu kể tiền sử). Test chưa bắt lỗi bỏ điều kiện `inExtra` (làm mẫu "N lần" chặt hơn, không nới).
- Ghi chú về "tập con": ở mức một dòng và cặp dòng không có hồi quy nào. Ở mức văn bản nhiều dòng, khi mẫu mới bỏ sớm một dòng nguy hiểm thì mảnh vô hại kề bên (ví dụ "tối") không còn bị bỏ "kéo theo" như ở T103; dòng nguy hiểm vẫn bị bỏ, và so với `main` trước T88 không có dòng nào được giữ thêm.

- Bước 2 (cùng ngày): cờ `FPT_OCR_ENABLED=true` bật riêng mục 2/3 khi mục đó dùng `fpt-llm`, không mở gộp hồ sơ, lọc triệu chứng, chuỗi agent (vẫn theo `AI_API_ENABLED`). File: `lib/ai/fpt-ocr-mode.js`, `lib/ai/ai-api-mode.js`, route `doc-chu`/`doc-phieu-xn`, `app/page.js`, `doctor-workspace.js`, `sources-grid.js`, `.env.example`, `trien-khai-vps.md`; test `test/t106-fpt-ocr-mode.test.js`.

## 2026-12-29 - T116: nút soạn nháp chọn được nhiều nhà cung cấp AI

- Đổi `lib/fpt-draft/` thành `lib/draft-providers/` (git mv): sổ đăng ký `index.js` + 4 bộ chuyển đổi `fpt-llm`, `openai-compatible`, `gemini`, `claude`. Bật bằng `DRAFT_PROVIDERS=` (mặc định rỗng = tắt; `FPT_DRAFT_ENABLED=true` cũ vẫn bật `fpt-llm`). Route mới `POST /api/nhap-ai {caseId, provider}`; `/api/nhap-fpt` giữ làm đường tương thích. Giao diện: `ai-draft-button.js` (0 nhà ẩn, 1 nhà chỉ nút, nhiều nhà có ô chọn), prop `draftProviders`.
- An toàn: trình duyệt chỉ nhận tên và nhãn; địa chỉ openai-compatible chỉ https (http chỉ loopback), cấm tài khoản/`?`/`#`, không theo chuyển hướng; `claude` mặc định tắt (quy định công ty). Quyền ca, CSRF, giới hạn lượt giữ như T114. Chỉ dữ liệu giả. Chưa gọi nhà thật.
- Test: 85 test `t116-*`, 12 lỗi cố ý ở server và 6 ở giao diện đều làm test đỏ. Reviewer độc lập ĐẠT, 3 lỗi nhẹ không chặn (danh sách loopback chặt hơn mức cần; `readSetting` import từ adapter OCR FPT; lượt lỗi vẫn tính vào hạn mức, như T114).
- Lưu ý: `/api/nhap-fpt` khi `fpt-llm` chưa bật nay trả 400 (trước là 403). Test giao diện đọc mã nguồn bằng regex, chưa render React.

## 2026-12-29 - T113: test trực tiếp cho `measure-rows.js`, `docx-para-style.js` và các hàm phụ của `docx-xml.js`
- Việc: thêm `test/word-preview-measure-rows.test.js` (182 dòng), `test/word-preview-measure-rows-more.test.js` (114 dòng), `test/word-preview-para-style-xml.test.js` (181 dòng), 23 test; không sửa code sản phẩm.
- Kiểm: agy viết, sau đó giao lại một vòng sửa vì 23/66 đột biến tự động còn sống; sau vòng sửa còn 0 sống sót. lint, build, test đạt (chỉ lỗi `.git` của worktree); reviewer độc lập ĐẠT, thêm test giải mã thực thể trong chữ của thẻ (đột biến bỏ `decodeEntities` bị bắt).
- Nghi vấn của code gốc (test KHÔNG khóa): comment trong `unwrap` nói bỏ phần `w:del` nhưng danh sách WRAPPERS không có `w:del`; `parseXml` đọc thuộc tính bằng so khớp chuỗi dấu nháy kép nên giá trị dấu nháy đơn không đọc được. Test đang khóa (có chủ ý nhưng nên biết): `parseXml("<w:p/><!-- cut")` không báo lỗi trong khi `"<w:p><!-- cut"` ném lỗi thiếu thẻ đóng.
- Còn lại (nhẹ, chưa khóa): dấu `[Nguồn: ...]`/`[ngoài chuẩn...]` trong `isPartlyHidden`, `row.note`, `paraCss` các nhánh `textIndent`/`align`/`shade`/`padding`.

## 2026-12-28 - T105: soát cặp dòng không nối sát khi dòng sau mở đầu "Đang dùng/uống"
- Việc: người dùng đồng ý nới có kiểm soát lỗi bỏ nhầm 2 dòng (`Ho khan` + `Đang dùng metformin` bị bỏ cả hai vì bản nối sát "khanđang dùng" mất miễn trừ tự khai). Phương án ban đầu (bỏ nối sát mọi dòng mở đầu chữ hoa) bị agent thử thấy lọt khi cắt giữa từ (`Bệnh nhân bị vi` / `Êm phổi`), nên người dùng chọn phương án hẹp: chỉ bỏ bản nối sát khi dòng sau mở đầu đúng `Đang dùng` / `Đang uống`. Bản có dấu cách và lớp T88 vẫn soát như cũ. Reviewer tìm ra lách: động từ chỉnh thuốc ở dòng trước (`Tự ngưng` / `Đang dùng amlodipin`, `giảm liều`, `Bỏ`, `Thay`...) nên đã thêm điều kiện: dòng trước kết thúc bằng động từ chỉnh thuốc thì vẫn soát bản nối sát (bỏ cả hai như cũ). Reviewer lần 2 thấy danh sách động từ còn sót (`Hạ liều`, `Cắt`, `Thôi`, `Chuyển`, `Chỉnh liều`...): đã mở rộng danh sách và thêm điều kiện câu "dòng trước + tên thuốc" (bỏ chữ "Đang dùng") phải qua bộ chặn chẩn đoán/thuốc và mẫu T88; test dùng danh sách động từ độc lập. Soát lần 3 (người dùng đồng ý sửa vòng 4): dấu câu ngay sau "Đang dùng" (`Đơn` / `Đang dùng: thuốc paracetamol`, `Losartan ngày` / `Đang uống,2 lần`) làm câu soát không khớp mẫu chặn; đã bỏ cả dấu câu, ký hiệu, ký tự ẩn khi dựng câu soát.
- File: `lib/claude-draft/draft-line-filter.js` (`isJoinedPairBlockedBase`); test mới `test/t105-soat-cap-khong-noi-sat.test.js`; `test/t72-skill-claude-hsba-loc.test.js` (cặp `Ho khan` giờ giữ cả hai); `docs/05-mau/skill-claude-hsba.md` (giữ dặn dấu chấm, sửa lý do); `docs/02-ky-thuat/dinh-dang-nhap-claude.md`; brief `docs/giao-viec/t105-soat-cap-khong-noi-sat-tu-moi.md`.
- Kiểm: 29 câu cắt giữa từ và 6 cặp tách từ/số vẫn bị bỏ; 2000 cặp ngẫu nhiên: 18 cặp được nới, đều đúng điều kiện (không có động từ chỉnh thuốc ở dòng trước), không cặp 2 dòng nào chặt hơn; lint/test/build đạt.
- Còn lại (có sẵn, ngoài phạm vi): `Tiền sử tăng huyết áp 5 năm` + `Đang dùng amlodipin` không dấu chấm vẫn bị bỏ (chữ "tăng" khớp `NEW_ORDER_PATTERN` ở `lib/merge`); dòng chỉ có tên người (`Nguyễn Văn An`) không bị chặn; cắt từ qua 3 dòng vẫn lách được; chỉ xét cặp 2 dòng (chuỗi 3–4 dòng có thể khác main ở dòng nào được giữ, đều là lối lách có sẵn); `Ăn uống được` + `Đang dùng amlodipin` vẫn bỏ (đọc như "uống <thuốc>"); danh sách động từ chỉnh thuốc liệt kê tay, có bộ chặn của main làm lớp dự phòng.

## 2026-12-29 - T119: đọc chữ viết tay, đọc phiếu xét nghiệm, gộp hồ sơ dùng được model bất kỳ chuẩn OpenAI

- Thêm nhà `openai-compatible` vào `OCR_PROVIDER`, `LAB_PROVIDER`, `MERGE_PROVIDER` (lọc triệu chứng đi theo merge). Cấu hình ở `.env`: `OPENAI_COMPAT_URL`, `OPENAI_COMPAT_API_KEY` (tùy chọn), `OPENAI_COMPAT_MODEL`, và model riêng `OCR_/LAB_/MERGE_OPENAI_COMPAT_MODEL` (model đọc ảnh khác model chỉ đọc chữ). Mã: `lib/ai/openai-compat.js` (dùng chung), `lib/ocr/providers/openai-compatible.js`, `lib/merge/providers-openai-compatible.js`.
- An toàn: vẫn sau cổng `AI_API_ENABLED`, KHÔNG mở ngoại lệ `FPT_OCR_ENABLED` cho nhà này; địa chỉ https (http chỉ loopback), cấm tài khoản/`?`/`#`, không theo chuyển hướng; ảnh chỉ PNG/JPG/WebP (PDF bị chặn trước khi gọi mạng); lỗi chỉ là câu cố định; nhà cũ không đổi hành vi. Chỉ dữ liệu giả, chưa gọi nhà thật.
- Prompt hệ thống của gộp hồ sơ gửi bằng vai `system` riêng (thêm tham số `system` tùy chọn cho lớp gọi chung; không truyền thì T116 giữ y như cũ). Kết quả bị cắt dở: OCR cảnh báo, phiếu và gộp hồ sơ coi là lỗi `too_long`.
- Test: 40 test `t119-*` mới, lỗi cố ý ở cả hai nửa đều làm test đỏ. Reviewer độc lập ĐẠT. Còn việc nhẹ để sau: câu báo lỗi PDF viết ở 3 nơi (chưa gom hằng chung).

## 2026-12-29 - T109: loại ký tự tàng hình và dấu `_` lách bộ lọc nháp Claude (chỉ chặn thêm)
- Việc: ký tự không hiển thị (điều khiển C0/C1, U+034F, U+3164, U+2800, variation selector, U+FFFC, vùng riêng...), dấu cách đặc biệt (NBSP, U+2000-200A, U+202F, U+3000...) và dấu `_` thay dấu cách từng lách được luật T88/T103/T107. File: `lib/claude-draft/invisible-chars.js` (mới), `lib/claude-draft/underscore-guard.js` (mới), `lib/claude-draft/draft-format.js` (gọi bước xóa ở đầu và bước 5 `_` ở cuối, cả mục choChuaChac/canhBao), `docs/02-ky-thuat/dinh-dang-nhap-claude.md`; test `test/t109-ky-tu-tang-hinh.test.js` (33 test). Không đổi `lib/merge/**`, `draft-line-filter.js`.
- Kiểm: reviewer độc lập vòng 1 KHÔNG ĐẠT (test so dòng gốc nên luôn đạt; còn ký tự lọt), đã sửa; vòng 2 ĐẠT. Gây lỗi cố ý: bỏ bước xóa làm 11-18 test đỏ, bỏ từng ký tự làm 1-2 test đỏ; fuzz 791 ca + 3000 vòng ngẫu nhiên: 0 dòng lọt mà bản cũ bỏ; dòng 60.000 ký tự dưới 300 ms; `°C`, `µ`, `⁹`, `²`, dấu tiếng Việt giữ nguyên.
- Còn tồn đọng (có từ trước, ngoài phạm vi): số điện thoại/CCCD tách bằng dấu cách (ví dụ `CCCD 0012 0300 4567`) vẫn lọt ở bộ che PII trong `lib/merge`; dấu kết hợp (U+0301...) chưa xóa vì có thể làm hỏng chữ tiếng Việt; `draft-format.js` đã 198 dòng, lần sau cần tách.

## 2026-12-29 - T73 bước 1: thử connector MCP bằng MCP Inspector
- Việc: website thử cổng 3100 + Postgres thử + khoá giả (không dùng `.env`), MCP Inspector 2.21.0, dữ liệu giả CA-001. OAuth `bacsi1`, giao thức 2026-07-28 (giữ `legacy: "reject"`), 6 công cụ, `danh_sach_ca`, `lay_loi_thoai`, `ghi_nhap_hsba` đạt.
- File: `docs/04-van-hanh/2026-12-29-nghiem-thu-t73-buoc-1.md` (mới), `docs/02-ky-thuat/connector-mcp-cong-cu.md`, `docs/README.md`.
- Còn lại: chưa ghi nhận kết quả khối PDF (`lay_phieu_xet_nghiem`) và ảnh (`lay_anh_ghi_chu`), để bước 2 với Claude thật (cần HTTPS công khai); lỗi `Tăng huyết áp` + `Đang dùng` bị bỏ cả hai dòng chuyển sang T112.

## 2026-12-29 - T114: che SĐT/CCCD viết tách nhóm và email có dấu cách
- Việc: xử lý tồn đọng từ T68/T109 — bộ che PII trong `lib/merge` bỏ sót SĐT/CCCD tách nhóm (`09 12 34 56 78`, `CCCD 0012 0300 4567`, `001 099 012 345`) và email có dấu cách quanh `@`.
- File: mới `lib/merge/grouped-pii-mask.js` (quét cụm số theo tuyến tính, chỉ che SĐT di động/cố định và CCCD 12 số đúng nhóm, bỏ qua ngày giờ/huyết áp/chỉ số xét nghiệm), sửa `lib/merge/pii-and-rx-guard.js` (gọi bước che mới trước các mẫu cũ), `lib/merge/pii-guard-patterns.js` (`EMAIL_PATTERN` cho phép dấu cách quanh `@` và quanh dấu chấm nhưng không nuốt dấu chấm cuối câu); test mới `test/t114-pii-nhom-so.test.js`.
- Kiểm: test riêng 7 ca và các test PII/T109/nguồn tạm/agent fullwidth đạt; không che nhầm ngày giờ viết tách, HA 120/80, 10⁹/L, 1.8 m²; chuỗi dài 60 000 ký tự xử lý dưới 100 ms; lint sạch lỗi.

## 2026-12-29 - T115: che PII cài dấu kết hợp (tồn đọng T109)
- Việc: SĐT/CCCD/họ tên/email bị chèn dấu kết hợp (ví dụ `09\u030112 34 56 78`) trước đây lọt mọi mẫu PII vì `maskResidualPii` chỉ chuẩn hóa NFC. Đã bỏ dấu kết hợp còn sót sau NFC trước khi quét PII: chữ Việt hợp lệ (kể cả đầu vào dạng NFD) đã được NFC dựng thành ký tự sẵn nên giữ nguyên, chỉ dấu rời còn sót mới bị bỏ.
- File: sửa `lib/merge/pii-and-rx-guard.js` (`LEFTOVER_COMBINING_MARK_PATTERN`), test mới `test/t115-pii-dau-ket-hop.test.js`.
- Kiểm: test riêng 6 ca (SĐT/CCCD/họ tên/email cài dấu, lọc dòng nháp Claude, lời thoại kho tạm, toàn bộ ký tự tiếng Việt dạng NFD giữ nguyên, ký hiệu lâm sàng 10⁹/L, m², °C, µmol/L giữ nguyên); chuỗi 52 500 ký tự xử lý dưới 20 ms; lint/test/build sẽ chạy trước khi tạo PR.
- Còn tồn đọng liên quan (có từ trước): tên người đứng một mình không có nhãn vẫn có thể lọt; kết hợp với `draft-format.js` (198 dòng) cần tách khi sửa tiếp.

- Còn lại: chưa ghi nhận kết quả khối PDF (`lay_phieu_xet_nghiem`) và ảnh (`lay_anh_ghi_chu`), để bước 2 với Claude thật (cần HTTPS công khai); lỗi `Tăng huyết áp` + `Đang dùng` bị bỏ cả hai dòng chuyển sang T150.

## 2026-12-29 - T150: "tăng" đứng trước tên bệnh không còn bị hiểu là kê thêm thuốc
- Việc: nháp Claude bỏ nhầm cả hai dòng `Tăng huyết áp 5 năm` + `Đang dùng amlodipin` vì chữ "tăng" khớp `NEW_ORDER_PATTERN`. Người dùng đồng ý nới theo phương án hẹp: chỉ bỏ qua `tăng <tên bệnh>` trong danh sách đóng (kèm `vô căn`). Chỉ nới khi cả dòng không còn dấu hiệu liều hay cách dùng; có nghi ngờ thì xử lý như `main`. Dòng được nới ghép với dòng cạnh bị chặn thì chỉ bỏ dòng được nới. Rủi ro đã chấp nhận: bộ gộp A5 giữ `Đang dùng metformin tăng men gan`.
- File: `lib/merge/new-order-intent.js` (mới, `hasNewOrderIntent`), `lib/merge/bare-drug-order.js`, `lib/merge/pii-and-rx-guard.js`, `lib/claude-draft/draft-line-filter.js`, `lib/claude-draft/draft-format.js`, `lib/claude-draft/drop-blocked-pairs.js` (mới); test mới `test/t150-tang-truoc-ten-benh.test.js`, `test/t150-cap-dong-so-voi-main.test.js` (dùng chung `test/t150-helpers.js`); đổi kỳ vọng ở test T105, T72; `docs/02-ky-thuat/dinh-dang-nhap-claude.md`, `docs/05-mau/skill-claude-hsba.md`, brief `docs/giao-viec/t150-tang-truoc-ten-benh.md`.
- Vòng 3: danh sách cấm `DOSE_SIGN_RE` để lọt `dừng`, `phối hợp`, `twice daily`...; đổi sang danh sách cho phép (còn sót chữ hay số lạ thì như `main`), kiểm thêm dấu tiếng Việt; thêm `test/t150-danh-sach-cho-phep.test.js`, chuyển `isRecognizedDrugName` sang `bare-drug-order-data.js`; test so với `main` tự bỏ qua khi Node thiếu `module.registerHooks`.
- Lưu ý có sẵn từ trước (ngoài phạm vi): bộ chặn gộp hồ sơ `lib/merge` không chặn `tăng liều amlodipin` khi câu không có động từ dùng thuốc; bộ lọc nháp Claude vẫn chặn.

## 2026-12-29 - T117: sửa lỗi nhỏ bộ đọc xem trước Word (thuộc tính nháy đơn, bảng % thiếu tblGrid)
- Việc: xử lý 2 tồn đọng từ T110/T113 — `attr()` chỉ đọc thuộc tính dùng dấu nháy kép (XML hợp lệ còn dùng nháy đơn) và bảng khai bề rộng theo `%` nhưng thiếu `tblGrid` bị tính `width: 0px`. Đã cho `attr()` quét tuần tự từng thuộc tính, nhận cả nháy đơn/nháy kép và không đọc nhầm thuộc tính nằm trong giá trị thuộc tính khác; bảng `%` thiếu `tblGrid` chia đều bề rộng mục tiêu theo số cột thật đếm từ các hàng. Ghi chú: `w:del` không nằm trong `WRAPPERS` là có chủ ý (bị bỏ qua nguyên khối nên không hiện phần đã xóa, test T110 đang khóa hành vi này).
- File: sửa `lib/word-preview/docx-xml.js` (129 → 157 dòng), `lib/word-preview/docx-table.js` (127 → 138 dòng); test mới `test/t117-docx-xml-attr-bang-pct.test.js` (70 dòng).
- Kiểm: 4 test mới và 55 test xem trước Word liên quan đạt; lint/test/build chạy trước khi tạo PR.

## 2026-12-29 - T118: "ăn uống được" không còn bị hiểu là lệnh dùng thuốc
- Việc: xử lý tồn đọng T105 — cặp `Ăn uống được` + `Đang dùng amlodipin` trước đây bị bỏ cả hai vì bản soát cặp bỏ chữ "Đang dùng" rồi bộ chặn gộp hồ sơ hiểu `uống ... amlodipin` là lệnh dùng thuốc. Đã thêm ngoại lệ hẹp trong `findDrugOrdersInClause`: bỏ qua động từ `uống` khi nằm đúng cụm `ăn uống được` (cả chữ NFD). `uống amlodipin`, `ăn uống amlodipin`, `uống được amlodipin` và câu kèm liều vẫn bị chặn như cũ.
- File: sửa `lib/merge/bare-drug-order.js` (155 → 157 dòng), cập nhật kỳ vọng test T105 (`Ăn uống được` + `Đang dùng amlodipin` nay giữ cả hai), test mới `test/t118-an-uong-duoc-dang-dung.test.js`.
- Kiểm: test T105/T118/T150 đạt; lint/test/build chạy trước khi tạo PR.

## 2026-12-29 - T119: che dòng chỉ có họ tên người không kèm nhãn
- Việc: xử lý tồn đọng T107/T115 — dòng chỉ có họ tên người (`Nguyễn Văn An`) không nhãn vẫn lọt bộ che PII. Thêm bước che theo dòng sau các mẫu cũ: chỉ che khi cả dòng (sau khi tách gạch đầu dòng, dấu câu, thẻ `[Nguồn: ...]`) gồm 2–5 từ viết hoa chữ đầu (hoặc IN HOA toàn bộ), từ đầu là họ phổ biến và từ thứ hai là tên đệm hợp lệ nếu có từ 3 từ trở lên, không trùng từ y khoa. Không che câu lâm sàng, tiêu đề mục in hoa, tên bệnh, tên mẫu `Việt Y`; tên nằm trong câu dài hơn vẫn chưa che (ghi giới hạn). Sửa luôn câu mô tả trong `docs/05-mau/skill-claude-hsba.md` cho đúng hành vi mới.
- File: mới `lib/merge/bare-name-mask.js` (102 dòng); sửa `lib/merge/pii-and-rx-guard.js` (184 → 186 dòng); test mới `test/t119-che-ten-dung-mot-minh.test.js` (8 ca).
- Kiểm: test T119 và 65 test liên quan đạt; lint/test/build chạy trước khi tạo PR.

## 2026-12-29 - T151: sửa bộ 3 dòng chặt hơn bản cũ và chữ ra lệnh dính tên thuốc
- Việc: (1) bộ `Tăng huyết áp` / `Đang dùng amlodipin` / `3 lần nhập viện` làm mất dòng 3 mà bản trước T150 giữ: nay lọc theo luật cũ trước, phần nới chỉ cứu thêm dòng; (2) `stoplosartan`, `bidamlodipin`, `x2amlodipin`... lọt vì tên thuốc khớp theo đuôi: phần nới nay chỉ nhận token toàn chữ, không mở đầu bằng chữ ra lệnh (tên có nguyên trong danh sách thuốc thì luôn nhận).
- File: `lib/claude-draft/filter-block-lines.js` (mới, chuyển `filterBlockLines` ra khỏi `draft-format.js`), `draft-format.js`, `draft-line-filter.js`, `underscore-guard.js`, `lib/merge/new-order-intent.js`; test mới `test/t151-bo-ba-dong-va-chu-dinh.test.js`; brief `docs/giao-viec/t151-bo-ba-dong-va-chu-dinh.md`.
- Còn lại: chữ dính với tiền tố ngoài danh sách (ví dụ `kelosartan`) vẫn lọt ở phần nới.

## 2026-12-29 - T120: test trực tiếp cho bộ lọc nháp Claude và nguồn soạn nháp
- Làm: 4 module trước chỉ được test gián tiếp nay có test riêng, KHÔNG sửa mã nguồn: `underscore-guard` và `drop-blocked-pairs` (bộ lọc nháp Claude), `draft-sources` (gom lời thoại và ảnh cho AI soạn nháp: trần ký tự/ảnh/dung lượng, bỏ PDF, thứ tự `seq`, lỗi quyền xem ca không lộ nội dung) và `openai-chat` (header khóa chỉ khi có khóa, vai `system`, `max_tokens`, `redirect:"error"`, lỗi chỉ mang mã `reason`, không lộ thân phản hồi/khóa/địa chỉ).
- File: test mới `test/t120-claude-draft-guards.test.js` (13 test), `test/t120-draft-sources.test.js` (13), `test/t120-openai-chat.test.js` (10).
- Kiểm: lint sạch, build đạt, `npm test` chỉ đỏ đúng 1 lỗi `.git` của worktree. Thử 11 lỗi cố ý trên bản sao mã nguồn: ban đầu sót 1 (bước thay `_` bằng dấu cách), đã thêm test dòng `Chẩn_đoán:_viêm_phổi`, nay cả 11 đều làm test đỏ. Reviewer độc lập ĐẠT (không lỗi nặng).

## 2026-12-29 - T121: phiếu khảo sát máy đo tại phòng khám
- Làm: soạn phiếu để 2 bạn mang qua phòng khám ghi thông tin máy đo huyết áp và máy đo chỉ số: nhận diện máy, cổng/Bluetooth/phần mềm, tài liệu giao thức, dữ liệu máy cho ra, môi trường, đánh giá nhanh. Quy tắc: chỉ ghi thông tin máy, không ghi/chụp kết quả bệnh nhân thật. Chỉ tài liệu, không mã.
- File: mới `docs/05-mau/phieu-khao-sat-may-do-phong-kham.md`; thêm 1 dòng `docs/README.md`.

## 2026-12-29 - T153: không chặn nhầm mốc "sau ăn cách 2/3 giờ" và "đánh giá sau 5, 10 phút"
- Việc: người dùng chốt các cụm hợp lệ cần giữ (`sau ăn cách 2 giờ`, `sau ăn cách 3 giờ`, `đánh giá sau 5, 10 phút`). Tách mẫu `cách N giờ` khỏi `FREQ_RE`; chỉ bỏ qua khi ngay trước là `sau/trước (khi/bữa) ăn`, còn `cách 8 giờ`, `Amoxicillin cách 8 giờ`, `Uống cách 8 giờ`, `cách mỗi 8 giờ` vẫn bị chặn. `Đánh giá sau 5, 10 phút` vốn đã được giữ, thêm test khóa hành vi.
- File: sửa `lib/claude-draft/claude-extra-block-more.js`; test mới `test/t153-bo-nham-sau-an-danh-gia.test.js` (2 ca); cập nhật `docs/02-ky-thuat/dinh-dang-nhap-claude.md`.
- Kiểm: test T153/T103/T107/T151/T152 đạt; lint/test/build chạy trước khi tạo PR.

## 2026-12-29 - T152: chữ ra lệnh dính tên thuốc có tiền tố ngoài danh sách T151
- Việc: xử lý tồn đọng T151 — `kelosartan`, `cholosartan`, `canlosartan`... vẫn lọt phần nới vì danh sách tiền tố T151 chỉ có các động từ chỉnh thuốc. Đã bổ sung mọi chữ ra lệnh 1 từ của `NEW_ORDER_PATTERN` (`ke`, `toa`, `nen`, `cho`, `hay`, `phai`, `can`, `thi`, `se`, `len`, `nang`, `bs`) và `uong` vào danh sách tiền tố cấm dính ở phần nới; thêm `candesartan` vào danh sách tên thuốc để thuốc thật bắt đầu bằng `can` không bị chặn nhầm.
- File: sửa `lib/merge/new-order-intent.js`, `lib/merge/bare-drug-order-data.js`; test mới `test/t152-chu-dinh-tien-to-ngoai-danh-sach.test.js` (3 ca).
- Kiểm: test T152/T151/T150 đạt; lint/test/build chạy trước khi tạo PR.

## 2026-12-29 - T152: vá 3 lỗ có sẵn của bộ lọc nháp Claude và bộ gộp A5
- Việc: (1) nhiều dòng bị bỏ dây chuyền làm lọc chạy bậc hai (20 000 ký tự mất khoảng 10 giây, 60 000 ký tự khoảng 88 giây; nay dưới 0,5 giây); (2) y lệnh tách 3 dòng (`Ngưng` / `Tăng huyết áp đang dùng` / `amlodipin`) vẫn được giữ; (3) `kelosartan`, `neustatin`... lọt phần nới vì tên khớp theo đuôi.
- File: mới `lib/claude-draft/command-fragment.js`, `lib/merge/relaxed-drug-names.js`, `test/t152-va-lo-bo-loc-nhap.test.js`; sửa `drop-blocked-pairs.js`, `filter-block-lines.js`, `lib/merge/new-order-intent.js`; brief `docs/giao-viec/t152-va-lo-bo-loc-nhap.md`.
- Còn lại: đầu vào 60 000 ký tự toàn dòng ngắn vẫn mất 0,4–2 giây (tăng tuyến tính, do mỗi dòng và cặp qua nhiều lượt soát); mảnh y lệnh chỉ nhận theo danh sách từ, cách viết lạ vẫn có thể lọt.
- Vòng 2 sau soát: câu kể "đã ngưng" ("Ho đã ngưng"...) không còn làm mất câu 3 dòng (còn chặn oan "Giảm bạch cầu", "Tiêu chảy tự ngưng"... để việc sau); thêm cách viết y lệnh; thêm tên thuốc; sửa lỗi một dòng 57 000 ký tự làm treo máy chủ (bộ lọc nháp 30 giây, A5 15 giây ở vòng 1; nay dưới 0,1 giây). Số đo khác ở 60 000 ký tự nhiều dòng không đổi: 0,2–0,9 giây. Test mới `test/t152b-manh-y-lenh-va-dong-dai.test.js`. Danh sách mảnh y lệnh là danh sách cấm nên không bao giờ kín.

## 2026-12-30 - T122: đề xuất thiết kế AI hỏi bệnh và mẫu giao diện
- Làm: viết đề xuất thiết kế AI hỏi bệnh khi bệnh nhân ngồi chờ, dựa trên bản demo "Hỏi bệnh bằng giọng nói" (chỉ đọc được chữ hiển thị, không đọc được mã nguồn demo). Gồm giao diện 3 màn 360px, cách làm không trễ (một phiên Soniox cho cả buổi, chuyển câu ngay khi chọn hoặc nói xong, giọng đọc sẵn của trình duyệt), dữ liệu cần lưu và các quyết định cần duyệt. Lưu CHỮ bệnh nhân nói và đáp án đã chọn, KHÔNG lưu âm thanh; đề xuất thêm loại `hoi_benh` vào kho tạm 72 giờ (mở rộng Ngoại lệ 2, chỉ dữ liệu giả cho tới khi pháp lý duyệt). Chỉ tài liệu và mẫu HTML, chưa có mã chạy thật.
- File: mới `docs/03-san-pham/ai-hoi-benh-de-xuat-thiet-ke.md`, `docs/06-design/ai-hoi-benh-mau-giao-dien.html`; thêm 2 dòng `docs/README.md`.
## 2026-12-30 - T154: mảnh y lệnh còn lọt và chặn oan câu triệu chứng
- Việc: (1) thêm cách viết y lệnh tách 3 dòng (`Tạm thời ngưng`, `Thuốc hạ áp ngưng`, `BS: không dùng`, `D.C`...); (2) `Giảm bạch cầu`, `Ngưng kinh`, `Nôn tự dừng` không còn làm mất câu tiền sử bên cạnh; (3) ngoại lệ `thở`/`tim` chỉ tính khi đứng ngay sau động từ.
- File: `lib/claude-draft/command-fragment.js`; test mới `test/t154-manh-y-lenh-va-chan-oan.test.js`; brief `docs/giao-viec/t154-manh-y-lenh-va-chan-oan.md`.
- Còn lại: danh sách mảnh y lệnh là danh sách cấm nên không bao giờ kín; y lệnh đã bị bộ lọc bỏ (ví dụ `Giảm amlodipin`) không làm mốc bỏ dòng bên cạnh (có từ T152).
- Vòng 2: `giảm ...` và `... tự ngưng` mặc định là y lệnh, chỉ miễn triệu chứng/xét nghiệm trong danh sách ngắn; `Đã dặn: không dùng`, `Đã tư vấn ngưng`, `Tạm ngưng nhé`, `Không sử dụng nữa` được tính; `Ngừng kinh, ngưng thuốc` hết được ngoại lệ. Test `test/t154b-giam-va-tu-ngung.test.js`.
- Rủi ro đã chấp nhận: chặn oan `Khi nghỉ thì ngưng`, `Sáng nay ngưng`, `Đến tối thì ngừng`; `Phù chân, tự ngưng` được miễn.
- Vòng 3: `giảm <triệu chứng>` còn kèm ngưng/đổi/thuốc/liều/tên thuốc là y lệnh; `tự ngưng` chỉ miễn khi cả phần trước là đúng một triệu chứng hoặc thuốc lá/lào; `tu dung` không dấu được chặn lại. Còn chặn oan (về phía an toàn) triệu chứng ngoài danh sách như `Giảm Hb`, `Đau đầu tự ngưng`; gõ không dấu không được miễn; danh sách cấm nên không kín.

## 2026-12-30 - T124: Trang Hỏi bệnh bước P1 (chưa lưu server)

- Trang mới `/hoi-benh` (bác sĩ đăng nhập): 3 màn Chuẩn bị, Hỏi, Xem lại; chọn mã ca từ danh sách ca được xem; một phiên Soniox cho cả buổi; chọn đáp án tự sang câu kế sau 150 ms; câu nói tự do/số tự sang câu sau ~1,2 giây im lặng; đọc to bằng `speechSynthesis`; nhập tay, bỏ qua, câu trước, kết thúc sớm.
- Logic thuần ở `lib/hoi-benh/` (ngân hàng 8 câu giả, reducer, cắt chữ theo câu, khớp lời nói với đáp án) có 22 test `test/t124-*.test.js`; giao diện ở `components/hoi-benh/`, `hooks/use-hoi-benh-*.js`, `app/hoi-benh/page.js`.
- Chưa lưu gì lên server, không ghi trình duyệt, không lưu âm thanh (P2 mới lưu kho tạm). Cần thử micro/giọng đọc thật trên Chrome hoặc Edge (localhost/HTTPS) vì chưa kiểm được ở đây.

## 2026-12-30 - T125: Tách và thêm test cho quyết định khi im lặng của trang Hỏi bệnh

- Tách luật "bệnh nhân nói xong thì làm gì" từ hook ra hàm thuần `decideOnSilence` (`lib/hoi-benh/silence-decision.js`); hook `use-hoi-benh-session.js` dùng hàm này, hành vi giữ nguyên.
- Sửa nhỏ: câu nói tự do và câu số nay NỐI lời mới vào lời cũ (trước đây ghi đè, quay lại Câu trước rồi nói tiếp thì mất lời cũ).
- 16 test mới (`test/t125-*.test.js`): đủ 4 kiểu câu, khớp/không khớp/nhập nhằng, nối ghi chú, ca biên reducer và segmenter. Lỗi cố ý đều làm test đỏ.
- Còn lại: reducer vẫn cho `next` tăng index sau khi `finish` sớm (vô hại, giao diện không gửi); hook ghép mic/hẹn giờ vẫn chưa có test vì chưa có bộ render React.

## 2027-01-01 - T127: Khối "Số đo" nhập tay trên màn hình bác sĩ

- Khối mới "Số đo" (`components/doctor/measures-panel.js`, `measure-field.js`, `measures-pi-table.js`) ngay sau khối lời trao đổi: huyết áp và nhịp tim hai tay, SpO2, nhiệt độ 3 vùng, bảng PI 8 kinh (thu gọn). Ô `inputMode="decimal"`, cao 44px, nhãn đọc được bằng trình đọc màn hình; cạnh mỗi số hiện nguồn (gõ tay / máy đo / nghe từ mic).
- Logic thuần ở `lib/measures/`: `measures-state.js` (tạo rỗng, đặt giá trị, mỗi số là `{ value, source, at }`), `ranges.js` (chặn gõ nhầm, nhận dấu phẩy và dấu chấm), `apply-measures.js` (thay đúng ô 4a, 4d, 4e), `conflicts.js` (cảnh báo khi ghi chú ghi số khác), `overlay.js` (giữ số sau khi AI gộp).
- `composeVietYDraft` và `composeLocalDraft` nhận thêm `measures`; không truyền thì nháp y hệt cũ. Số đo không gửi cho AI, không lưu database hay trình duyệt, không log.
- 8 test `test/t127-khoi-so-do.test.js`. Chưa có bộ render React nên phần giao diện và chặn sửa khi ca khóa (đi qua `updateCurrentCaseDraft`) chưa có test tự động; cần thử tay ở 360px.
- Còn lại: nối máy PI (T129), máy huyết áp, số nghe từ mic (T130) vào `source` "may_do" / "ghi_am".

## 2027-01-01 - T130: Lấy nhiệt độ và huyết áp từ lời bác sĩ nói (phần lib)

- Tệp mới `lib/merge/viet-y-spoken-vitals.js` (+ `viet-y-spoken-number.js` đọc số bằng chữ): nhận nhiệt độ trán / lòng bàn tay / lòng bàn chân ("trán 36,5", "36 độ 2", "ba mươi sáu độ rưỡi") và huyết áp tay trái/phải ("128 trên 82", "128/82", số bằng chữ).
- Chỉ nhận khi câu nói rõ vị trí đo; nhiệt độ ngoài 34–42 °C, huyết áp vô lý, số đi kèm tuổi/ngày/mg/viên... bị bỏ. Nói lại thì lấy số sau, kèm `changed` và `previous`.
- `extractVietYClinicalData` trả thêm `spokenVitals` (chỉ đề xuất, KHÔNG ghi vào `boTuChuan`). 6 test ở `test/viet-y-spoken-vitals.test.js`.
- Còn lại: giao diện bác sĩ bấm xác nhận (T127), và luật "số từ máy đứng trước số nghe được, lệch thì báo" khi có máy đo (Việc 7, 8).

## 2027-01-01 - T128: gợi ý từ y khoa cho ghi âm Soniox
- Việc: cấu hình khởi động Soniox gửi thêm `context` (domain, topic, danh sách từ y khoa) cho mỗi phiên; giữ nguyên `model`, `language_hints`, tách người nói; không dịch, không tự sửa chữ sau nhận dạng.
- File: mới `lib/soniox/medical-terms.js` (chia nhóm, phòng khám duyệt và bổ sung), `test/t128-tu-vung-y-khoa.test.js` (4 test); sửa `lib/soniox/constants.js`, `test/soniox-transcript.test.js`.
- CHƯA đo độ chính xác và chưa thử với Soniox thật: người dùng cần đọc cùng một đoạn mẫu trước và sau, đếm số từ y khoa sai rồi ghi vào đây.

### T130 sửa sau soát độc lập (1/1/2027)

- Dấu phẩy và dấu câu là ranh giới: không đọc phần lẻ sang vế sau ("trán 36 độ, năm nay 40 tuổi" ra 36), và chỉ xét đơn vị tuổi/ngày khi chưa qua dấu phẩy ("128 trên 82, năm ngày nay" vẫn nhận).
- Nói lại lòng bàn tay/lòng bàn chân nay báo đúng `changed` (mốc khớp một lần). "36 độ hai lăm" ra 36,25; quá 2 chữ số lẻ hoặc số lẻ đứng trước từ lạ thì không nhận. Nhận thêm "36,5°C" và "tay phải 131/84 tay trái 128/82".
- `spokenVitals` đọc từ bản đã che số cũ ("lần trước trán 37,5" không còn thành đề xuất). Thêm 6 test.
- Sửa đọc nhầm số (2/1/2027, 5 vòng): tách `viet-y-spoken-{number,context,correction,bp}.js`. Số nói trước tên tay (kể cả "cánh tay", "của tay", có mạch chen giữa) thì để trống, không đoán tay. Bỏ số cũ, số của người nhà, số trong lời dặn; "nhầm", "à không" lấy số sửa lại. "Mẹ bị huyết áp cao, huyết áp tay trái 128/82" vẫn đọc được số của bệnh nhân. Test `t130b` đến `t130f`.
- Còn lại: "huyết áp tay trái 160/100 là của mẹ" vẫn ra số, nên bác sĩ vẫn phải nhìn số và tên tay trước khi bấm xác nhận. Chưa thử bằng mic thật.

## 2027-01-01 - T126: file Word tải về là chữ thật, nằm đúng chỗ trong form

- Thêm chế độ `mode = "draft" | "final"` cho `fillVietYTemplateXml` (`lib/word-export/viet-y-template-fill.js`): mặc định `"draft"` giữ nguyên hành vi cũ cho tờ xem trước sửa được trên màn hình; `docx-builder.js` gọi với `mode: "final"` cho file Word tải về.
- Tạo mới `lib/word-export/viet-y-inline-fill.js`: điền chữ thật (Times New Roman, màu đen, cùng cỡ đoạn mẫu) vào Mục 2a, 2b, 2c, 3, 4a (`T……/ P……/`, nhịp tim, SpO2), 4b (pH nước tiểu/bọt), 4c (mmol/l, mg/dl không tự đổi đơn vị), 4d tham chiếu, 4f/4g, 6 (0); bỏ khung `BẢN NHÁP ·`, nhãn `[Nguồn: ...]`, gạch đầu dòng và các chữ giữ chỗ; giá trị không khớp chỗ trống hoặc mẫu thiếu chỗ trống thì in xuống đoạn dưới (không mất chữ); giữ nguyên và tô vàng cụm chưa chắc (`[35,9?]`, `[không rõ]`).
- Cập nhật `lib/word-export/ooxml-edit.js` (đọc/thay đoạn theo `paraId`, xóa chữ mẫu, nối run, lấy cỡ chữ đoạn) và `lib/word-export/viet-y-tables-fill.js` (chế độ `final` để trống ô chưa có số, xóa chữ mẫu ở 8 ô mạch và ô chiều cao `1m`, giữ tô nền ngoài chuẩn ở bảng nhiệt và PI).
- Thêm `test/t126-word-chu-that.test.js` (9 nhóm ca kiểm bắt buộc) và cập nhật các test cũ kiểm file tải về (`word-export.test.js`, `word-template-fill.test.js`, `viet-y-sua-file-word.test.js`, `viet-y-tham-chieu-nhiet-luu.test.js`, `viet-y-trinh-bay-word.test.js`, `viet-y-ngay-kham.test.js`, `viet-y-song-dung-cot.test.js`, `viet-y-merge-and-docx.test.js`, `e2e-flow-audit.test.js`). Chưa mở thử file `.docx` bằng Microsoft Word thật (chờ người dùng mở kiểm trực quan).
- Vòng 2 sau soát: không còn mất chữ thật ở file tải về: "Sốt: không có", "—" là dữ liệu (chỉ cụm trong ngoặc vuông do code sinh mới là chỗ trống); dòng "YBS kết luận/nhận định" có chữ bác sĩ được in; một tay có 2 số thì cả câu xuống đoạn dưới. Tách 4a–4c sang `lib/word-export/viet-y-inline-vitals.js`. Chỉ tô vàng cụm chưa chắc, không tô cả câu. Test 1b so hash XML chế độ draft với code cũ.
- Mục 1 (người dùng quyết 1/1/2027): dòng không có ô trong bảng (phiên khám, nghề nghiệp...) in thành đoạn chữ thường ngay trên bảng Mục 1; ý đã vào ô không in lặp; dòng họ tên, điện thoại, địa chỉ, email, CCCD vẫn bỏ.
- Còn lại (có từ trước, cả hai chế độ): ghi chú thêm trong 4d/4e, câu "Huyết áp tay trái 128/82, tay phải 131/84" và dòng tiểu mục không có ":" ngay sau "(g) Tóm lược" bị parser bỏ.
- Vòng 3 (2/1/2027, không mất chữ ở chế độ `final`): tách `lib/word-export/viet-y-placeholder.js`; `isBlankLine` chỉ bỏ dòng "Nhãn: [giữ chỗ]" khi nhãn khớp trọn danh sách nhãn do code sinh (thêm `Ưu tiên cắt nguy cơ` ở Mục 4g đối chiếu từ `viet-y-draft-sections.js`) hoặc phần trước `:`/`=` đúng trọn là `YBS kết luận`/`YBS nhận định`; khóa đúng trọn 12 cụm giữ chỗ do code sinh (ngoặc vuông chứa chữ khác giữ nguyên và tô vàng ở cả câu thường, 4a lẫn ô bảng); `[BS xác nhận]` chỉ bỏ khi đứng một mình, đứng cạnh chữ thật thì giữ nguyên và tô vàng; thay cụm giữ chỗ giữa/cuối câu bằng `……` ở bước in cuối (`textRuns`, `finalRuns`) mà vẫn giữ tách tay Trái/Phải ở 4a; Mục 5 đưa dòng mạch thật đầu tiên vào ô mạch, các dòng mạch thật sau và `không có`/`—` in nguyên dòng ở ghi chú thêm (chỉ nhận nhãn đầu dòng). Thêm `test/t126b-khong-mat-chu.test.js` (9 ca) và `test/t126c-ngoac-vuong-co-chu.test.js` (7 ca).
- Còn lại sau vòng 3 (có từ trước T126, ở bộ đọc nháp `viet-y-draft-parser-helpers.js`, làm việc riêng): `YBS kết luận: [BS điền: <chữ thật>]`, `Bảng Lục bộ: <chữ thật> [BS điền]` và `(1)–(10) …: [BS điền: <chữ thật>]` vẫn bị bỏ cả dòng; "Họ tên ..." không có dấu hai chấm còn lọt vào file; ba vùng nhiệt gõ chung một dòng thì một số vào cả ba ô.

### T126 sửa lỗi cũ của file Word (2/1/2027)

- Bộ đọc nháp (`viet-y-draft-parser-helpers.js`, `viet-y-placeholder.js`): chỉ bỏ dòng giữ chỗ do code sinh; chữ bác sĩ viết trong ngoặc vuông hoặc cạnh ngoặc vuông không còn bị bỏ cả dòng.
- Bộ che tên mới (`lib/word-export/name-guard.js`, `name-guard-words.js`): che tên sau "Họ tên", "Người bệnh", "Tên", "BN" kể cả không có dấu hai chấm; áp dụng cho nháp, xem trước và file Word.
- Vòng 5: không ẩn nhầm "TRƯƠNG LỰC CƠ", "LƯU KIM LUỒN", "ĐINH NỘI TỦY", "TĂNG THỊ LỰC"; "Họ tên Phạm Vi Giả" được ẩn. Test `t126d` đến `t126h`.
- Gộp với form BADT (PR #161): giữ luật bỏ tiêu đề, tách vùng nhiệt và cảnh báo nháp quá dài của `main`; luật bỏ dòng giữ chỗ dùng một hàm `shouldSkipDraftLine`; hai test đổi neo `w14:paraId` sang form mới. Tên sau "Người nhà:" ở Mục 2 đến 6 vẫn lọt (có sẵn trên `main`).
- Còn lại: nhãn yếu đi với họ trùng từ thường và tên đệm ngoài danh sách vẫn lọt ("Người bệnh Hoàng Hải Giả"); vài cụm hiếm vẫn bị ẩn nhầm ("BN VÕ THUẬT"); tên gõ vào ô tên chỉ số của bảng xét nghiệm vẫn ra file (việc riêng). Chưa mở bằng Microsoft Word thật. Vẫn chỉ dùng mã ca, không gõ tên thật.

## 2027-01-02 - T131: file Word tải về dùng form BADT mới của phòng khám

- `exportApprovedCaseDocx` nay dựng file từ `assets/templates/viet-y-badt-chuan.docx` qua `lib/word-export/badt-*.js` (neo theo `w14:paraId`, theo `docs/02-ky-thuat/anh-xa-form-badt.md`). Bản nháp trong web vẫn là mục 1/ đến 6/; màn hình và `buildMedicalRecordDocxBuffer` vẫn dùng form cũ tới T132.
- Số đo in đậm, cụm chưa chắc và câu in sẵn như đã khám được tô vàng. Bỏ `SpO2 =98` in sẵn, `Nhiệt Lưu không chuẩn` đổi thành `chuẩn / không chuẩn`. Chẩn đoán, phần C và chữ ký giữ nguyên form trống.
- Hai vòng sửa sau soát: dòng không tách được số vẫn in nguyên văn, số nhiệt lấy theo nhãn đầu dòng (ghi chú nhắc vùng khác không làm nhảy số), không ghép sai đơn vị, nhãn "khi đói" chỉ bật khi mọi số đều ghi chắc chắn.
- Test: `test/t131*.test.js` (5 tệp); test form cũ chuyển sang kiểm qua `buildMedicalRecordDocxBuffer`. Mở bằng Microsoft Word thật được, 10 trang với ca giả CA-001.
- Còn lại: bộ đọc nháp dùng chung còn bỏ vài dòng (việc riêng T126d); sóng PI có dấu `;` thì dòng đó in lặp; `npm run build` (Turbopack) chưa chạy trên nhánh này vì worktree dùng `node_modules` liên kết, build webpack đạt.

## 2027-01-02 - T132: tờ Word trên màn hình dùng form BADT mới

- `buildPaperModel` dựng tờ bằng `fillBadtTemplateXml(..., { mode: "draft" })` và gắn 14 khung sửa bằng `lib/word-preview/badt-edit-regions.js` (nhận khung theo neo `w14:paraId`). `/api/mau-word?v=badt` trả mẫu mới; mẫu thiếu neo thì hiện thông báo lỗi. File tải về không đổi so với T131. Code và mẫu form cũ CHƯA gỡ, chờ người dùng xem form mới.
- Vòng 1: dòng ở 4d, 4e không in được ra Word có cảnh báo trên khung; khung 4f và 4g hiện đúng chữ khi (g) viết trước (f).
- Vòng 2: nháp quá 12.000 ký tự có cảnh báo trên tờ; thêm dòng ở một khung không đổi khóa React của khối khác, tránh ngắt bộ gõ tiếng Việt.
- Test: `test/t132*.test.js` (3 tệp). Đã xem tờ và sửa thử trên trình duyệt bằng trang tạm, cả khổ 360px, trước hai vòng sửa. CHƯA thử trên trang bác sĩ sau đăng nhập, ca khoá, và bộ gõ tiếng Việt thật.
- Còn lại: số đo và dòng YBS hiện cả trên form lẫn trong khung xanh, chờ người dùng quyết. Lỗi có sẵn trên `main`: mục 5 trống mà gõ "5/12 tái khám" thì mất số đo (T126e).

## 2027-01-02 - T126d đến T126j: bộ đọc nháp và ô nhiệt không mất chữ

- Bộ đọc nháp (`viet-y-draft-parser*.js`, `viet-y-placeholder.js`): chỉ bỏ dòng tiêu đề và dòng giữ chỗ khi đúng trọn cụm do code sinh. "Huyết áp 130/80 mmHg", `[BS điền: <chữ thật>]` nay vào Word. Mục 5 trống mà gõ "5/12 tái khám" ở mục khác không còn làm mất nhiệt lưu, glucose.
- Nhiệt lưu (`viet-y-temp-rows.js` mới): tách từng vùng trước khi lấy số, dòng gộp ba vùng vào đúng ba ô, tay trái (kể cả `T`, `(T)`) không vào ô lòng bàn tay phải.
- Ô số đo trên tờ Word (`lib/word-preview/cell-typing.js` mới): mỗi phím ghi từ nháp lúc mở ô, hết dòng rác và ghi chú lặp. Ô nhiệt chỉ hiện ý đầu (`36,7`); ý sau ("đau đầu") nằm ngoài ô, luôn được giữ, sửa ở khung mục 4d. Ý đầu bằng chữ ("không đo") bị giá trị mới thay.
- Mục 1 form mới: "Người nhà: …" chỉ bỏ khi phần sau giống tên người, chữ viết tắt THA, ĐTĐ, COPD vẫn in.
- Kiểm: 3029 test đạt, 1 bỏ qua; lint 0 lỗi; build webpack đạt; gõ thử trên trình duyệt với CA-001; reviewer ĐẠT ở T126j (các vòng trước bị trả lại).
- Còn lại: một vùng ghi hai lần, xoá số đầu thì Word in số sau; gõ số kèm chữ (`36,7 đo lại`) thì Word in cả dòng riêng, chỗ số ở dòng (d) để trống; tên người còn lọt ở vài dạng ở Mục 1 và Mục 2. Phần dòng giữ chỗ trùng nhánh `t126-loi-cu-file-word`, khi gộp giữ cách `shouldSkipDraftLine` của nhánh đó.
- T126k (ba lỗi nhẹ reviewer nêu): gõ lại cả cụm không lặp ghi chú; `36,7 độ`, `36,7 - 36,9`, `36, 7` là một giá trị, số mới thay hết, còn `36,7 - 8h sáng` vẫn giữ ghi chú; mở ô chưa gõ không báo đỏ. 3056 test đạt, 1 bỏ qua; lint, build webpack đạt; đã so 666 ca với bản T126j.

## 2027-01-02 - T127 vòng sửa: khối "Số đo" không làm mất số
- Lỗi 1: `getMeasuredBlockKeys` (`lib/measures/overlay.js`) liệt kê đúng mục có số nhập (`sec4a`, `sec4d`, `sec4e`); `planClaudeDraft` (`lib/claude-draft/accept-plan.js`) nhận thêm `measures` (từ `hooks/use-auto-draft.js`) để khi thay trọn nháp mất cấu trúc vẫn giữ số đã nhập và đưa bản Claude khác biệt (khác khung trống) sang `offers` (`from: "claude"`).
- Lỗi 2: `applyMeasuresToData` giữ số chung khác tay nhập vào `bpUnsided`/`hrUnsided` khi mới nhập một tay để `buildSection4Lines` in dòng `Ghi chú ghi thêm: ... (không ghi tay nào)` ngay dưới dòng `Áp huyết:` ở 4a; `findMeasureConflicts` báo cảnh báo số chung khi khác mọi tay đã nhập (đủ hai tay chỉ cảnh báo, trùng một tay thì bỏ qua).
- Lỗi nhẹ 3–7: thêm cảnh báo khác số bảng PI (PI, PR) so bằng số; chặn số lẻ ở tâm thu/tâm trương/nhịp tim/PR (`ranges.js`); so SpO2 bằng số và hiện dấu phẩy thập phân; đổi `|` và xuống dòng trong ô Sóng thành dấu cách; hiện lời nhắc khi chỉ nhập tâm thu hoặc tâm trương ở `components/doctor/measures-panel.js`.
- Kiểm thử: thêm `test/t127b-khong-mat-so-do.test.js` (13 ca; ca 1, 3, 6, 7, 10, 11, 12, 13 đỏ trên mã cũ và xanh trên mã mới). Chưa kiểm thử giao diện React trực tiếp trên trình duyệt (lời nhắc thiếu cặp huyết áp ở 360px).
- Nhận bản AI gộp: `overlayMeasureBlocks` nay chỉ đặt lại mục có số nhập (trước đây đặt lại cả 4a, 4d, 4e).
- Soát độc lập: không có lỗi nặng; không truyền số đo thì kết quả giống hệt mã cũ. Để lại việc sau: PR ghi kèm "l/p" chưa được cảnh báo; số chưa chắc `[..?]` cảnh báo chưa đồng nhất; bản Claude chỉ khác khoảng trắng cuối dòng vẫn tạo đề xuất trống; dán khung mẫu trống rồi nhận nháp Claude vẫn có thể mất số đã nhập (lỗi có từ trước).
- Vòng 2: cảnh báo PR ghi kèm đơn vị; số chưa chắc `[..?]` so phần số bên trong và ghi "(chưa chắc)"; bản Claude chỉ khác khoảng trắng không tạo đề xuất; dán khung mẫu trống rồi nhận nháp Claude vẫn giữ số đã nhập. Soát độc lập: 5.400 tổ hợp, không mất số hay chữ. Thêm `test/t127c-so-do-vong-2.test.js`.
- Vòng 3: nhịp tim, huyết áp trong ghi chú không đọc được thành số thì cảnh báo bằng nguyên văn; dán khung trống có dấu cách cuối dòng vẫn giữ số đã nhập; sửa test "che SĐT giả" thỉnh thoảng đỏ vì trùng số trong mốc thời gian. Lint, build đạt; 2724 test đạt, 0 lỗi, 1 bỏ qua.

## 2027-01-02 - T137: đổi ca không còn khối "Số đo" của ca cũ
- Lỗi có trên `main` từ T127: `MeasuresPanel` và `TempSourceBar` trong `components/doctor/sources-grid.js` là hai khối anh em cùng `key={caseId}`, React giữ lại khối cũ khi đổi ca; gõ số vào khối đó thì số ghi sang ca trước.
- Sửa: key của `MeasuresPanel` thành `so-do-${caseId}`; thêm `test/t137-doi-ca-so-do.test.js` (đỏ 2/2 trên mã cũ).
- Lint, build đạt; test 2726 đạt, 0 lỗi, 1 bỏ qua. Soát độc lập trên trình duyệt với màn hình đầy đủ, 3 ca, đổi 12 lần: mã cũ sai 12/12, mã mới 0/12; số của từng ca còn nguyên. Chưa thử đổi ca khi đang ghi âm hoặc đang đọc ảnh.
- Còn nhẹ: test so chữ của `key`, không so giá trị.

## 2027-01-02 - T135, T136: bác sĩ xác nhận số nghe được, số chưa xác nhận không vào nháp
- T135: số đo nghe được (huyết áp có nói rõ tay, nhiệt độ trán, lòng bàn tay, lòng bàn chân) hiện thành đề xuất ở đầu khối "Số đo" với nút "Dùng số này" / "Thay bằng số này" và "Bỏ qua"; không có nút nhận tất cả; khoá nút khi đang ghi âm. Tệp chính: `lib/measures/spoken-suggestions.js`, `components/doctor/spoken-suggestions.js`, `components/doctor/measures-panel.js`.
- T136: huyết áp từ lời nói không còn tự vào mục 4a (`lib/merge/viet-y-extractor.js`, `lib/merge/viet-y-phieu-parser.js`), chỉ vào khi bác sĩ bấm nhận. Nhịp tim và SpO2 nghe được vẫn tự vào như cũ. Huyết áp nói không rõ tay không được nhận (kế hoạch Việc 6), câu gốc vẫn ở mục 2(a).
- Đổi test cũ: ca 2 của `test/t64-symptom-service-and-merge.test.js` từng đòi huyết áp nghe được tự vào 4a, nay đòi không tự vào.
- Lint, build đạt; test 2741 đạt, 0 lỗi, 1 bỏ qua. Soát độc lập đạt: luồng nhập lời nói, đề xuất, nhận, xoá, đổi ca trên trình duyệt; nhịp tim và SpO2 giống `main` ở 25.200 tổ hợp. Chưa thử Soniox thật, AI thật, điện thoại thật.
- Còn lại: nháp do AI soạn khi bác sĩ nhận vẫn có thể mang huyết áp nghe được vào 4a (có sẵn từ trước); bộ đọc số trên `main` còn nhầm tay ở vài câu (T130); ghi chú chỉ ghi "Trái: 119/73" không kèm chữ huyết áp thì không còn đọc nhờ tiêu đề trong lời nói.

## 2027-01-02 - T132d: gỡ form Word cũ, chỉ còn form BADT

- Người dùng chốt bỏ form cũ. Nhánh gộp T131, T132, T126d–k và `main`. Xoá mẫu `viet-y-benh-an-mau.docx`, `docx-builder.js`, `viet-y-template-fill.js`, `viet-y-tables-fill.js`, `measure-*.js`, `cell-typing.js`, `word-paper-cell.js`; rút gọn các tệp dùng chung.
- Ô số đo bấm được trên tờ (phần ô nhiệt của T126j, T126k) chỉ có ở form cũ nên gỡ theo. Trên form BADT sửa nhiệt, PI ở khung xanh 4d, 4e hoặc khối "Số đo". Bộ đọc nháp của T126d vẫn dùng.
- Test: bỏ 11 tệp chỉ dành cho form cũ, chuyển các tệp dùng chung sang BADT, thêm `test/t132d-go-form-cu.test.js` chặn form cũ quay lại.
- Reviewer ĐẠT; vòng 2 bổ sung test YBS, "(trống)", dòng Phiên khám, cảnh báo dòng ẩn trên BADT và bỏ nốt code thừa.
- Kiểm: 2802 test đạt, 1 bỏ qua; lint 0 lỗi; build webpack đạt; 50 bản nháp giả cho màn hình và file Word giống hệt trước khi gỡ; sửa khung 4d, ca chỉ xem và khổ 360px đã thử trên trình duyệt bằng trang tạm.
- Còn lại: số ngoài chuẩn không được đánh dấu trong file Word (chỉ bản nháp có ghi); nhiệt kèm ghi chú (`37,2; chân lạnh`) in cả dòng riêng, chỗ số ở (d) để trống; chưa thử trang bác sĩ sau đăng nhập và bộ gõ tiếng Việt thật.

## 2027-01-02 - T138: tờ Word trống có nút điền mẫu, không bảo bấm khung xanh

- Ca chưa có nháp thì không có khung xanh, nhưng thanh trên tờ vẫn ghi "Bấm khung xanh để sửa" làm người dùng tìm không thấy. Nay dòng này chỉ hiện khi có khung (`lib/word-preview/paper-hint.js`).
- Dưới thông báo "Chưa có nháp theo mẫu" có nút "Điền mẫu lời trao đổi". Nút ẩn khi mục 1 đã có chữ, nguồn đang bận, ca khoá hoặc đã có nháp.
- Test: `test/t138-huong-dan-khung-xanh.test.js`. Lint 0 lỗi, 2823 test đạt, 1 bỏ qua, build webpack đạt.

## 2027-01-02 - T161: đánh số lại mục 1–4 liền nhau

- Bốn nguồn 1 Lời trao đổi, 2 Ghi chú viết tay, 3 Phiếu xét nghiệm, 4 Ghi chú bác sĩ nay đứng liền nhau. "Số đo" và "Lưu tạm cho Claude" (không đánh số) chuyển xuống sau mục 4 (`components/doctor/sources-grid.js`).
- Sửa `test/nguon-tam-giao-dien.test.js` theo thứ tự mới. Còn 1 test cũ đỏ sẵn: `T23` báo thư mục `.vscode/` lạ ở gốc (chưa theo dõi, của người dùng), không liên quan.
- Lint 0 lỗi, build đạt.

## 2027-01-02 - T160: sắp lại trang khám theo quy trình (bước 1)

- Khu "Khu vực cho Claude" (câu lệnh, ô JSON) chuyển xuống cuối trang và luôn thu gọn lúc đầu; bác sĩ thấy ngay ghi âm (mục 1) sau thẻ ca khám. Trang ngắn lại khoảng 470px ở màn 1024px.
- Bỏ chữ "GIAI ĐOẠN 1" khỏi đầu trang (chỉ còn "PHIÊN KHÁM").
- Chưa sửa: lỗi 503 của `/api/nguon-tam` và `/api/nhap-claude` trên máy (nghi DB/khóa mã hóa chưa cấu hình); đánh số mục 1–4 còn xen mục không số.
- Lint 0 lỗi, 2975 test đạt, 1 bỏ qua, build đạt.

## 2027-01-02 - T139: số đo nghe từ mic và tên người nhà, ba lỗi nhỏ còn lại

- Số đo (`viet-y-spoken-bp.js`, `viet-y-spoken-context.js`, `viet-y-spoken-vitals.js`): số nói trước tên tay, có tối đa 3 cụm mạch, nhịp thở, SpO2 chen giữa ("mạch 78 lần một phút") thì để trống, không đoán tay. Tiền sử "mẹ bị huyết áp cao nhiều năm" không còn làm mất số của bệnh nhân.
- Che tên (`name-guard.js`, `name-guard-relative.js` mới): ẩn tên sau "Người nhà", "Thân nhân", "Người thân", "Người đưa đến", "Người liên hệ", cả khi có từ quan hệ ("anh trai") và tên thứ hai trên cùng dòng. Mục 1 vẫn bỏ cả dòng có tên người nhà.
- Còn lại: "mạch 78 và SpO2 98" chen giữa vẫn nhầm tay (có sẵn trên `main`); kể huyết áp của mẹ rồi của bố trong một câu có thể ra số của bố; địa chỉ viết sau tên và tên trùng từ y khoa ("Kim Tuyến") còn sót ở Mục 2 đến 6. Mục 1 bỏ mất "Người nhà: em gái Đái Tháo Đường" khi tên bệnh viết hoa mọi chữ đầu; viết "em gái đái tháo đường" hoặc "ĐTĐ" thì vẫn in. Chưa thử bằng mic và Microsoft Word thật.

## 2027-01-02 - T140: "Lý do vào viện" trong file Word lấy lời bệnh nhân

- Trước đây lấy dòng đầu Mục 2a nên in ra "[Người nói 1]: Chào anh.". Nay `lib/word-export/badt-visit-reason.js` chọn dòng đầu tiên không phải lời bác sĩ, câu hỏi, lời chào, lời mời hay từ đệm ("Dạ."); không có thì để trống. Các dòng còn lại vẫn đủ ở Bệnh sử, nguyên văn.
- Dòng dưới ảnh đổi từ "Ngày: ……/……/2026" thành "Ngày: ……/……/……" (Word và tờ xem trước); không sửa tệp mẫu.
- Còn lại: ghi âm không cho biết ai là bác sĩ nên câu bác sĩ không có dấu "?" vẫn có thể vào ô này; "Dạ không.", "Cảm ơn bác sĩ." chưa được bỏ qua; triệu chứng viết hoa ngay sau lời chào bị coi là tên. Bác sĩ cần xem lại ô này. Chưa thử Microsoft Word thật.

## 2027-01-02 - T162: thanh điều hướng nhanh trên màn nhỏ

- Dưới 1024px có thanh cố định ở đáy với 3 nút Nguồn, Nháp, Duyệt, nhảy tới `#muc-nguon`, `#muc-nhap`, `#muc-duyet` (`components/doctor/workspace-quick-nav.js`, danh sách nút ở `lib/ui/quick-nav-items.js`). Từ 1024px thanh ẩn vì nguồn và nháp đã nằm cạnh nhau.
- Trang chừa 96px ở đáy để thanh không che nội dung; thông báo (toast) trên tablet dời lên 80px để không đè thanh.
- Đã thử ở 360px: bấm Nháp cuộn tới đầu bản nháp, không tràn ngang.
- Test: `test/t162-thanh-dieu-huong-nhanh.test.js`. Lint 0 lỗi, 3036 test đạt, build đạt.

## 2027-01-02 - T164: thu gọn mục Viết tay, Xét nghiệm, Số đo trên màn nhỏ

- `SourceCard` có thêm `collapsible`: dưới 1024px khối thu gọn sẵn, có nút "Mở"/"Thu gọn" (cao 44px, `aria-expanded`); từ 1024px luôn mở và không có nút. Nội dung chỉ ẩn bằng CSS nên dữ liệu đang nhập, ô chọn tệp và trạng thái vẫn giữ.
- Bật cho mục 2 Viết tay, 3 Xét nghiệm và Số đo. Mục 1 Lời trao đổi và 4 Ghi chú bác sĩ luôn mở.
- Sửa chữ "Khu vực cho Claude ở đầu trang" thành "ở cuối trang" (T160 đã chuyển khu này xuống cuối).
- Đo ở 360px: trang từ 5903px còn 4333px, không tràn ngang.
- Khi mục 2 hoặc 3 có lỗi (ví dụ lỗi đọc ảnh), khối tự mở và nút Thu gọn bị khóa để không bỏ sót lỗi (`forceOpen`).
- Test: `test/t164-thu-gon-muc-man-nho.test.js`. Lint 0 lỗi, 3037 test đạt, build đạt.

## 2027-01-02 - T163: phóng to ô tích

- Ô tích ở xác nhận che tên (viết tay, xét nghiệm), xác nhận duyệt và chọn triệu chứng đổi từ 16px sang 20px (`size-5`), cùng cỡ với trang Hỏi bệnh. Cả dòng nhãn vốn đã cao từ 44px nên vùng bấm không đổi.
- Đã đo ở 360px: ô tích 20x20, không tràn ngang.
- Test: `test/t163-o-tich-du-lon.test.js`. Lint 0 lỗi, 3035 test đạt, build đạt.

## 2027-01-02 - T141: số nghe được không còn bị ẩn trên màn nhỏ

- Từ T164, dưới 1024px khối "Số đo" thu gọn sẵn nên che mất đề xuất huyết áp nghe được, khối vẫn ghi "Chưa nhập". Nay khối tự mở và ghi "Chờ xác nhận số nghe được" hoặc "Đang có số lệch" (`lib/measures/panel-status.js`).
- `SourceCard`: đã ép mở thì ở lại trạng thái mở sau khi xử lý xong, để bác sĩ nhìn lại số và tiêu điểm không rơi vào ô ẩn. Nút Mở/Thu gọn có tên riêng từng mục; chữ trạng thái dài được xuống dòng.
- Đã thử ở 360px với ca giả: nói số, xác nhận, thu gọn, nói số khác, đổi ca, số lệch với ghi chú.
- Test: `test/t141-so-do-cho-xac-nhan.test.js`. Lint 0 lỗi, 3042 test đạt, 1 bỏ qua, build webpack đạt.
