# Kế hoạch T9 (`t9-soat-tong-the`): Soát tổng thể cả dự án, hoàn thiện `README.md` và kiểm chứng luồng đầu–cuối (đã duyệt 17/12/2026)

## Ràng buộc bắt buộc
- **LƯU Ý BẮT BUỘC KHI CHẠY QUA CLI (`-p`)**: Tự đọc các file dự án cần thiết trong thư mục làm việc hiện tại và tạo/sửa file **trực tiếp** bằng đường dẫn bên trong thư mục làm việc hiện tại. **TUYỆT ĐỐI KHÔNG gọi `invoke_subagent` hay `run_workflow`**, KHÔNG đọc `.env`, KHÔNG chạy lệnh terminal, KHÔNG quét `node_modules`, KHÔNG chạm ra ngoài thư mục làm việc hiện tại.
- JavaScript thuần (không TypeScript). Không tạo `tailwind.config.js`. Không cài thêm thư viện mới.
- **Mọi file tạo mới hoặc chỉnh sửa (kể cả `README.md` và `test/e2e-flow-audit.test.js`) đều phải `< 200` dòng**; có chú thích tiếng Việt ngắn gọn ở đầu file và đầu hàm.
- Giữ tương thích 100% với toàn bộ 218 unit test hiện có (`T1..T8`).

---

## Chi tiết các file cần sửa & tạo mới (tất cả `< 200` dòng)

### 1. Gia cố các điểm tồn đọng nhỏ từ vòng soát tổng thể T9
1. **`proxy.js`** (`< 45` dòng):
   - Ngay đầu hàm `proxy(request)`, bỏ qua tường minh:
     `pathname === "/_next" || pathname.startsWith("/_next/") || pathname === "/favicon.ico"` bên cạnh `/api` và `/login`.
   - Trong `config.matcher`, mở rộng để loại trừ `_next(?:/|$)` và các đuôi tài nguyên tĩnh `(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|mjs|map|woff2|woff|ttf)`.
2. **`app/api/cases/route.js`** (`< 20` dòng) & **`app/api/cases/[id]/route.js`** (`< 22` dòng):
   - Thêm chú thích tiếng Việt ngắn gọn ở đầu file và đầu hàm `GET`.
   - Gắn `headers: { "Cache-Control": "no-store" }` vào `NextResponse.json(...)` để đồng nhất chống lưu đệm dữ liệu ca khám với tất cả API `T3..T8`.
3. **`app/api/soniox-key/route.js`** (`< 42` dòng) & **`lib/soniox/key-service.js`** (`< 195` dòng):
   - Trong `app/api/soniox-key/route.js`: đọc `const user = await getSessionUser(request.headers);` và chặn sớm `401` (nếu `!user` hoặc thiếu `user.id` hợp lệ) / `403` (nếu `user.role !== "doctor"`) kèm `headers: { "Cache-Control": "no-store" }` **TRƯỚC KHI** gọi `await validateSonioxKeyRequest(request)` (để người chưa đăng nhập không ép server parse body JSON).
   - Trong `lib/soniox/key-service.js`: giữ nguyên chữ ký và hành vi `validateSonioxKeyRequest` (để 100% test trong `test/soniox-key-service.test.js` không bị ảnh hưởng), chỉ bổ sung `redirect: "error"` vào lệnh `fetchImpl(SONIOX_TEMP_KEY_URL, { ..., redirect: "error" })`.
4. **`lib/admin/audit-memory.js`** (`< 118` dòng):
   - Thêm bộ đếm tuần tự trên `globalThis.__troLyBacSiAdminAuditSeq` (tăng `++` mỗi lần tạo bản ghi, reset về `0` trong `clearAdminAuditEventsForTest`) để tạo `id: \`audit_${Date.now()}_${nextSeq}\`` không bao giờ bị trùng kể cả khi ghi nhiều sự kiện trong cùng `1ms` lúc bộ đệm đã đầy 50 dòng.
5. **`app/admin/page.js`** (`< 118` dòng):
   - Trong `AdminContent`, khi `!canAccessAdmin(user)`, gọi `recordAdminAuditEvent({ action: "access_denied", actorEmail: user.email || user.id, targetLabel: "GET /admin", detail: "Từ chối truy cập trang quản trị từ tài khoản không phải admin", tone: "alert" })` trước khi `return <AdminAccessDeniedView user={user} />;` (vẫn tuyệt đối không gọi `getAdminOverviewForUser`).
6. **`components/admin/accounts-panel.js`** (`< 180` dòng):
   - Đổi class ô `<input type="search">` từ `min-w-0 flex-1` sang `w-full min-w-0 sm:flex-1` để hiển thị trọn hàng thoáng đẹp trên màn hình `360px`, và thêm `break-words` vào phần hiển thị tên `{item.name}` trong `AccountIdentity`.
7. **`docker-compose.yml`** (`< 22` dòng) & **`.env.example`** (`< 36` dòng):
   - Trong `docker-compose.yml`: đổi `"5432:5432"` thành `"127.0.0.1:5432:5432"` để cổng PostgreSQL chỉ lắng nghe nội bộ loopback theo đúng `docs/bao-mat-va-rui-ro.md`.
   - Trong `.env.example`: bổ sung 2 dòng biến tùy chọn `ANTHROPIC_MERGE_MODEL=` và `GEMINI_MERGE_MODEL=` (để trống mặc định) ngay dưới nhóm cấu hình model OCR.

### 2. Hoàn thiện `README.md` (`< 185` dòng)
Viết lại `README.md` bằng tiếng Việt rõ ràng, mạch lạc cho người mới tiếp quản dự án Giai đoạn 1 (`15/12/2026 – 14/01/2027`), gồm:
1. **Giới thiệu & Công nghệ cốt lõi**: Next.js 16 (App Router, Turbopack), React 19, JavaScript thuần, Tailwind CSS v4 (`@theme` trong `app/globals.css`), font `Be Vietnam Pro`, PostgreSQL 16 + Drizzle ORM, Better Auth, Soniox `stt-rt-v6`, xuất Word `.docx` trên RAM (`docx`).
2. **Hướng dẫn cài đặt & chạy nhanh (5 bước)**:
   - Bước 1: `npm install`
   - Bước 2: Copy `.env.example` sang `.env` và điền `BETTER_AUTH_SECRET` (>= 32 ký tự), `DEMO_PASSWORD` (>= 8 ký tự), giữ `DEMO_MODE=true` để thử toàn luồng không tốn phí API.
   - Bước 3: Bật Docker Desktop và chạy `docker compose up -d` -> `npm run db:push` -> `npm run db:seed` (tạo 3 tài khoản mẫu `admin@demo.local`, `bacsi1@demo.local`, `bacsi2@demo.local`).
   - Bước 4: Chạy `npm run dev` và mở `http://localhost:3000` (lưu ý dùng `npm run dev` khi phát triển để tránh lệch mã hash CSS khi chạy `npm run build`).
   - Bước 5: Chạy kiểm chứng `npm run lint`, `npm test`, `npm run build`.
3. **Cấu trúc thư mục đóng gói**: Tóm tắt gọn vai trò của `app/`, `components/doctor/`, `components/admin/`, `components/ui/`, `hooks/`, `lib/` (`permissions`, `soniox`, `ocr`, `labs`, `merge`, `review`, `word-export`, `admin`), `scripts/`, `test/`.
4. **Chuyển từ chế độ Demo sang gọi AI thật (`DEMO_MODE=false`)**: Giải thích ngắn gọn cách điền `SONIOX_API_KEY`, chọn `OCR_PROVIDER` (`claude` | `gemini` | `fpt`), `LAB_PROVIDER`, `MERGE_PROVIDER` và khóa API tương ứng ở server `.env`.
5. **Bảng phân định minh bạch: Phần nào CHẠY THẬT vs Phần nào MÔ PHỎNG / GIỚI HẠN GĐ1** (đủ 8 hạng mục từ Đăng nhập/Phân quyền, Bàn bác sĩ, Ghi âm Soniox, OCR viết tay, Phiếu xét nghiệm, Gộp hồ sơ, Duyệt 5 trạng thái & Xuất Word `.docx`, Khu Admin `/admin`).
6. **Nguyên tắc bảo mật & Lưu ý trước Giai đoạn 2**: Tóm tắt các chốt chặn bắt buộc (chỉ dùng mã ca giả, không lưu âm thanh/ảnh/file tạm/ca khám vào DB ở GĐ1, xác nhận che họ tên & SĐT trước OCR, không tự chẩn đoán/kê thuốc, cổng Postgres `127.0.0.1`, cần người phụ trách pháp lý duyệt trước khi dùng dữ liệu thật ở GĐ2).

### 3. Tạo mới `test/e2e-flow-audit.test.js` (`< 195` dòng)
Viết bài kiểm thử tích hợp luồng đầu–cuối & quét tĩnh toàn dự án bằng `node:test` và `node:assert/strict` (chỉ import các module ESM thuần trong `../lib/**/*.js` và dùng `node:fs` + `node:zlib` `inflateRawSync`, KHÔNG import `"next/server"` trực tiếp):
1. **Test 1 — Luồng khám bệnh khép kín đầu–cuối của `bacsi1` trên `CA-001` (`T1 -> T7`, `DEMO_MODE: "true"`)**:
   - `listCasesForUser(bacsi1)` chỉ trả đúng `CA-001..CA-003`, không có tên bệnh nhân.
   - `issueSonioxKey` trả `{ mode: "demo" }` + `createTranscriptAssembler` ghép chuẩn lời thoại mẫu (T3).
   - `recognizeHandwriting` với magic bytes PNG hợp lệ + `redactedConfirmed: "true"` trả văn bản OCR (T4), và từ chối `400` nếu `redactedConfirmed: "false"`.
   - `readLabSheet` với magic bytes PDF (`%PDF-1.4 ... %%EOF`) + `redactedConfirmed: "true"` tự tính lại cờ `classifyLabValue` trên server (T5).
   - `mergeCaseRecord` gộp cả 4 nguồn thành bản nháp có đủ nhãn `[Nguồn: ...]`, che SĐT giả nếu có và lọc sạch câu chẩn đoán/kê đơn giả mạo từ nguồn không phải bác sĩ (T6).
   - Chạy `transitionCaseWorkflow` qua trọn vòng 5 trạng thái (`empty -> draft -> pending_review -> returned -> pending_review -> approved`) và gọi `exportApprovedCaseDocx` tạo buffer `.docx` thật trên RAM; giải nén `word/document.xml` xác nhận có `CA-001`, nhãn `[Nguồn:`, tên bác sĩ ký từ server và `0` PII (T7).
2. **Test 2 — Cách ly phân quyền 2 chiều Bác sĩ ↔ Quản trị viên (`T1, T3..T8`)**:
   - `bacsi1` truy cập `CA-004` của `bacsi2` bị `403` ở mọi dịch vụ (`getCaseForUser`, `issueSonioxKey`, `recognizeHandwriting`, `readLabSheet`, `mergeCaseRecord`, `exportApprovedCaseDocx`).
   - `bacsi1` gọi `getAdminOverviewForUser` / `createUserByAdmin` / `patchUserByAdmin` đều bị `403`, không chạm DB và sinh bản ghi cảnh báo `alert` có `id` duy nhất không trùng trong `audit-memory` kể cả khi gọi liên tiếp trong cùng `1ms`.
   - `admin` gọi các dịch vụ ca khám (`T1, T3..T7`) đều bị `403`, nhưng gọi `getAdminOverviewForUser` thành công `200` với DTO sạch `0` `password`/`token`.
3. **Test 3 — Quét tĩnh quy chuẩn kiến trúc & bảo mật toàn dự án (`T0..T9`)**:
   - Không tồn tại `tailwind.config.js`/`.mjs`/`.ts` và không có file `.ts`/`.tsx` trong `app/`, `components/`, `hooks/`, `lib/`, `scripts/`, `test/`.
   - `proxy.js` có nhánh bỏ qua `/_next/` và `/favicon.ico`; `docker-compose.yml` bind `127.0.0.1:5432:5432`.
   - Quét toàn bộ `app/`, `components/`, `hooks/`, `lib/`: `0` lệnh `console.log`/`console.error`/`console.warn`, `0` chuỗi `"Trần Thị Mai"`, `0` `writeFile`/`createWriteStream` ghi đĩa, `0` `localStorage`/`sessionStorage`; riêng `components/` và `hooks/` có `0` `process.env`.
   - Tất cả 8 route API nghiệp vụ (`cases`, `cases/[id]`, `soniox-key`, `doc-chu`, `doc-phieu-xn`, `gop-ho-so`, `xuat-word`, `admin/overview`, `admin/users`) đều chứa `"Cache-Control": "no-store"`.

## Tiêu chí nghiệm thu
1. Đã hoàn thành soát chéo chỉ đọc toàn dự án bằng `agy` với `0` lỗi NẶNG.
2. Tất cả 11 file sửa/tạo mới trong T9 đều `< 200` dòng, không cài thêm thư viện, giữ nguyên 100% 218 unit test cũ PASS.
3. `proxy.js` bỏ qua `/_next/...` & `/favicon.ico`; cả 8 nhóm API route nghiệp vụ đều gắn `Cache-Control: no-store`; `/api/soniox-key` xác thực phiên trước khi parse JSON body; `docker-compose.yml` bind `127.0.0.1:5432:5432`.
4. `audit-memory.js` dùng bộ đếm tuần tự không trùng `id` trong cùng `1ms`; `app/admin/page.js` ghi cảnh báo `403` khi bác sĩ mở `/admin`; ô tìm kiếm tài khoản ở `accounts-panel.js` rộng `w-full` trên `360px`.
5. `README.md` đầy đủ hướng dẫn cài đặt, vận hành và bảng **Chạy thật vs Mô phỏng / Giới hạn GĐ1**.
6. `test/e2e-flow-audit.test.js` PASS toàn bộ luồng đầu–cuối `T1 -> T8`, phân quyền 2 chiều và quét tĩnh bảo mật; `npm run lint`, `npm test`, `npm run build` đều PASS 100% và quét `.next/static/` có `0` khóa bí mật server.

## Lỗi cần sửa
(chưa có)
