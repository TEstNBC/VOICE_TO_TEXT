# Kế hoạch T8 (`t8-khu-admin`): Khu Admin riêng (`/admin`) — Tài khoản, Ma trận quyền, Nhật ký truy cập (đã duyệt 17/12/2026)

## Ràng buộc bắt buộc
- **LƯU Ý BẮT BUỘC KHI CHẠY QUA CLI (`-p`)**: Tự đọc các file dự án cần thiết trong thư mục làm việc hiện tại (`AGENTS.md`, `phong-kham-demo.html`, `lib/permissions.js`, `lib/db/schema.js`, `lib/db/index.js`, `lib/auth.js`, `lib/session.js`, `scripts/seed-demo.js`, `app/page.js`, `app/globals.css`, `components/auth/logout-button.js`, `components/ui/toast.js`, `test/permissions.test.js`) và tạo/sửa file **trực tiếp** bằng đường dẫn bên trong thư mục làm việc hiện tại. **TUYỆT ĐỐI KHÔNG gọi `invoke_subagent` hay `run_workflow`**, KHÔNG đọc `.env`, KHÔNG chạy lệnh terminal, KHÔNG chạm ra ngoài thư mục làm việc hiện tại.
- JavaScript thuần (không TypeScript). Không tạo `tailwind.config.js`. Không cài thêm bất kỳ thư viện nào. Chỉ dùng các token màu `@theme` đã khai báo sẵn trong `app/globals.css` (`ink`, `muted`, `line`, `page`, `paper`, `brand`, `brand-soft`, `brand-soft-line`, `brand-ink`, `avatar-bg`, `avatar-ink`, `ok`, `ok-ink`, `ok-soft`, `danger`, `alert-ink`, `alert-soft`, `alert-line`).
- Đóng gói sạch theo từng thư mục trách nhiệm đơn nhất; **100% file tạo mới và file chỉnh sửa (kể cả file test mới) đều phải `< 200` dòng**; có chú thích tiếng Việt ngắn gọn ở đầu file và đầu mỗi hàm. Trong `lib/**` luôn dùng import tương đối có đuôi `.js` để `node --test` chạy trực tiếp ESM.
- **Không đụng các file của nhánh song song `t7c-sua-mat-css`**: Tuyệt đối KHÔNG sửa `app/globals.css`, `app/login/page.js`, `proxy.js`, hay bất kỳ file nào trong `components/doctor/*`.
- **Bảo mật bắt buộc (T8 thuộc diện Soát BẮT BUỘC)**:
  1. Hàm dùng chung `canAccessAdmin(user)` trong `lib/permissions.js` áp dụng `fail-closed` (chỉ trả `true` khi `user` là object, `typeof user.id === "string" && user.id.trim() !== ""` và `user.role === "admin"`). Giữ nguyên 100% hàm `canViewCase(user, caseRecord)`.
  2. Bác sĩ (`role === "doctor"`) hoặc người chưa đăng nhập gọi `/api/admin/**` bị chặn ngay ở đầu handler (`401` chưa đăng nhập, `403` không phải `admin`) kèm `Cache-Control: no-store`, **trước khi đọc body và trước khi gọi bất kỳ hàm truy vấn DB nào**.
  3. Bác sĩ truy cập `/admin` bị chặn ngay ở Server Component `app/admin/page.js` **trước khi gọi `getAdminOverviewForUser`** (tuyệt đối không rò danh sách tài khoản/phiên xuống HTML hay RSC payload).
  4. Mọi truy vấn Drizzle trong `lib/admin/admin-queries.js` phải liệt kê cột tường minh; **tuyệt đối không select và không trả về `account.password`, `account.accessToken`, `account.refreshToken`, `account.idToken` hay `session.token`**. Thêm lớp lọc trắng DTO trong `lib/admin/admin-service.js`.
  5. Không lưu, không hiển thị và không `console.log`/`console.error` mật khẩu, token, tên bệnh nhân hay nội dung khám bệnh.
  6. Chặn admin tự hạ vai trò hoặc tự thu hồi phiên đăng nhập của chính tài khoản đang đăng nhập (`targetUserId === actor.id` → trả `400`).

---

## Chi tiết các file cần sửa & tạo mới (mọi file `< 200` dòng)

### 1. Mở rộng phân quyền nền tảng
- **`lib/permissions.js`** (sửa, `< 65` dòng):
  - Giữ nguyên `canViewCase(user, caseRecord)`.
  - Thêm `export function canAccessAdmin(user)`: kiểm tra `fail-closed`, chỉ trả `true` khi `user && typeof user === "object" && typeof user.id === "string" && user.id.trim() !== "" && user.role === "admin"`.
- **`test/permissions.test.js`** (sửa, `< 130` dòng):
  - Giữ nguyên toàn bộ test cũ của `canViewCase`.
  - Bổ sung nhóm `describe("canAccessAdmin - kiểm tra quyền truy cập khu quản trị (/admin)", ...)` kiểm tra đủ: `admin` hợp lệ (`true`), `doctor` (`false`), vai trò lạ `"nurse"`/`"superadmin"` (`false`), thiếu `id` hoặc `id: "   "` (`false`), `null`/`undefined`/chuỗi/mảng (`false`).

### 2. Tầng nghiệp vụ & bảo mật `lib/admin/`
- **`lib/admin/constants.js`** (tạo mới, `< 110` dòng):
  - `ADMIN_MAX_BODY_BYTES = 16 * 1024` (`16384`).
  - `ADMIN_ALLOWED_ROLES = Object.freeze(["doctor", "admin"])`.
  - `ADMIN_ROLE_LABELS = Object.freeze({ doctor: "Bác sĩ", admin: "Quản trị viên" })`.
  - `ADMIN_PERMISSION_MATRIX`: mảng đóng băng (`Object.freeze`) gồm 6 dòng chức năng bám sát `phong-kham-demo.html` và khớp tuyệt đối với `canViewCase` + `canAccessAdmin`:
    1. `id: "assigned_cases"`, `label: "Hồ sơ ca khám được phân công"`, `doctor: { view: true, edit: true, approve: true }`, `admin: { view: false, edit: false, approve: false }`, `note: "Bác sĩ chỉ xem ca của mình; Quản trị viên không xem ca khám"`
    2. `id: "other_cases"`, `label: "Hồ sơ ca khám của bác sĩ khác"`, `doctor: { view: false, edit: false, approve: false }`, `admin: { view: false, edit: false, approve: false }`, `note: "Chặn chéo 403 qua hàm canViewCase"`
    3. `id: "sources_ocr_voice"`, `label: "Ghi âm Soniox & OCR chữ viết / phiếu XN"`, `doctor: { view: true, edit: true, approve: false }`, `admin: { view: false, edit: false, approve: false }`, `note: "Chỉ bác sĩ phụ trách ca được trích xuất nguồn"`
    4. `id: "sign_export_word"`, `label: "Duyệt ký xác nhận & Xuất Word (.docx)"`, `doctor: { view: true, edit: false, approve: true }`, `admin: { view: false, edit: false, approve: false }`, `note: "Chỉ xuất file trên RAM sau khi bác sĩ ký duyệt"`
    5. `id: "admin_accounts"`, `label: "Quản trị tài khoản & phân quyền (/admin)"`, `doctor: { view: false, edit: false, approve: false }`, `admin: { view: true, edit: true, approve: true }`, `note: "Chặn 403 bác sĩ qua hàm canAccessAdmin"`
    6. `id: "admin_access_logs"`, `label: "Nhật ký truy cập & phiên đăng nhập"`, `doctor: { view: false, edit: false, approve: false }`, `admin: { view: true, edit: false, approve: false }`, `note: "Chỉ đọc siêu dữ liệu phiên, không lưu nội dung khám"`
- **`lib/admin/request-validator.js`** (tạo mới, `< 165` dòng):
  - `checkAdminAuth(user)`: `!user` → `{ ok: false, status: 401, error: "Vui lòng đăng nhập để tiếp tục." }`; `!canAccessAdmin(user)` → `{ ok: false, status: 403, error: "Tài khoản bác sĩ không có quyền truy cập khu vực quản trị (/admin)." }`; hợp lệ → `{ ok: true }`.
  - `validateAdminMutationHeaders(request)`:
    - Từ chối `403` nếu `sec-fetch-site` là `"cross-site"`.
    - Nếu có header `origin`, parse `new URL(origin).host` và so khớp với host hiệu lực (`x-forwarded-host` đầu tiên hoặc `host`); lệch hoặc URL hỏng → `403`.
    - Kiểm tra `content-type` bắt đầu bằng `"application/json"` (không khớp → `415`).
    - Nếu có `content-length`, kiểm tra số hợp lệ `<= ADMIN_MAX_BODY_BYTES` (vượt → `413`).
  - `readBoundedAdminJsonBody(request, maxBytes = ADMIN_MAX_BODY_BYTES)`: đọc stream theo chunk giới hạn `maxBytes` (vượt → `{ ok: false, status: 413, error: "Dữ liệu gửi lên vượt quá giới hạn 16KB." }`), parse JSON ra plain object (sai → `{ ok: false, status: 400, error: "Dữ liệu JSON không hợp lệ." }`).
  - `validateCreateUserPayload(body)`: chuẩn hóa `name` (trim, xóa ký tự điều khiển, dài `2..80` ký tự), `email` (trim + lowercase, dài `5..120` ký tự, khớp `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`), `password` (chuỗi dài `8..128` ký tự — không trim mật khẩu, tuyệt đối không phản chiếu mật khẩu vào thông báo lỗi), `role` thuộc `ADMIN_ALLOWED_ROLES`.
  - `validatePatchUserPayload(body, actorUserId)`: kiểm tra `targetUserId` (chuỗi trim `1..120` ký tự), `action` thuộc `["set_role", "revoke_sessions"]`; nếu `targetUserId === actorUserId` → `{ ok: false, status: 400, error: "Không thể tự thay đổi vai trò hoặc tự thu hồi phiên của chính tài khoản đang đăng nhập." }`; nếu `action === "set_role"` thì kiểm tra `role` thuộc `ADMIN_ALLOWED_ROLES`.
- **`lib/admin/audit-memory.js`** (tạo mới, `< 110` dòng):
  - Bộ đệm vòng trên `globalThis.__troLyBacSiAdminAudit` (tối đa `50` bản ghi mới nhất).
  - Hàm `maskIpAddress(ip)`: che đoạn cuối IPv4 (ví dụ `192.168.1.25` → `192.168.1.*`, `127.0.0.1` → `127.0.0.*`) hoặc rút gọn IPv6/rỗng thành `"Nội bộ"`.
  - Hàm `summarizeUserAgent(ua)`: rút gọn chuỗi `User-Agent` dài thành nhãn an toàn (`"Edge"`, `"Chrome"`, `"Firefox"`, `"Safari"`, hoặc `"Trình duyệt web"`).
  - `recordAdminAuditEvent({ action, actorEmail, targetLabel = "", detail = "", tone = "info", createdAt })`: chỉ nhận các trường chữ đã cắt ngắn an toàn (`<= 160` ký tự, bỏ ký tự điều khiển), tuyệt đối không nhận object tự do.
  - `listAdminAuditEvents()` và `clearAdminAuditEventsForTest()`.
- **`lib/admin/admin-queries.js`** (tạo mới, `< 175` dòng):
  - Dùng `asc`, `desc`, `eq` từ `"drizzle-orm"`, `randomUUID` từ `"node:crypto"`, `db` từ `"../db/index.js"`, `{ account, session, user }` từ `"../db/schema.js"`, `{ auth }` từ `"../auth.js"`.
  - `queryAdminUsersAndSessions()`:
    - Select tường minh bảng `user`: `{ id: user.id, name: user.name, email: user.email, role: user.role, emailVerified: user.emailVerified, createdAt: user.createdAt, updatedAt: user.updatedAt }`.
    - Select tường minh bảng `session` (sắp xếp `desc(session.createdAt)`, `limit(30)`): `{ id: session.id, userId: session.userId, expiresAt: session.expiresAt, createdAt: session.createdAt, ipAddress: session.ipAddress, userAgent: session.userAgent }` — **TUYỆT ĐỐI KHÔNG select `session.token` hay `account.password`**.
  - `insertManagedUser({ name, email, password, role })`:
    - Kiểm tra trùng `email` trước; nếu đã có trả `{ ok: false, status: 409, error: "Email này đã tồn tại trong hệ thống." }`.
    - Băm mật khẩu qua `const ctx = await auth.$context; const hashedPassword = await ctx.password.hash(password);` (giống hệt `scripts/seed-demo.js` để đăng nhập Better Auth tương thích 100%).
    - Dùng `db.transaction` chèn `user` (`id = "user_" + randomUUID().replace(/-/g, "").slice(0, 16)`) và `account` (`id = "acc_" + userId`, `accountId: userId`, `providerId: "credential"`, `userId`, `password: hashedPassword`). Bắt lỗi unique constraint `23505` trả `409`. Chỉ trả về DTO user an toàn (không trả `hashedPassword`).
  - `updateManagedUserRole({ targetUserId, role })`: cập nhật `role`, `updatedAt: new Date()` trên bảng `user` theo `eq(user.id, targetUserId)`, `.returning({ id: user.id, name: user.name, email: user.email, role: user.role, emailVerified: user.emailVerified, createdAt: user.createdAt })`; không thấy trả `{ ok: false, status: 404, error: "Không tìm thấy tài khoản cần cập nhật." }`.
  - `revokeManagedUserSessions({ targetUserId })`: kiểm tra tài khoản tồn tại (`404` nếu không có), xóa các dòng `session` có `eq(session.userId, targetUserId)` với `.returning({ id: session.id })`, trả `{ ok: true, targetEmail, revokedCount }`.
- **`lib/admin/admin-service.js`** (tạo mới, `< 185` dòng):
  - Tách lớp lọc trắng `toSafeUserDto(row, actorId, activeSessionCount)` (chỉ giữ `id`, `name`, `email`, `role`, `roleLabel`, `emailVerified`, `createdAt`, `activeSessionCount`, `isCurrentUser`) để dù nguồn dữ liệu có dư trường nhạy cảm cũng bị loại bỏ 100%.
  - `getAdminOverviewForUser({ actor, deps })`:
    - Kiểm tra `checkAdminAuth(actor)` **đầu tiên**; nếu `status === 403`, ghi `recordAdminAuditEvent` cảnh báo từ chối truy cập `/admin` và trả `403` ngay mà **không gọi `deps.queryAdminUsersAndSessions`**.
    - Tổng hợp `stats` (`totalUsers`, `doctorCount`, `adminCount`, `activeSessionCount`), `users`, `permissionMatrix: ADMIN_PERMISSION_MATRIX`, và `accessLogs` (kết hợp các phiên đăng nhập từ bảng `session` đã che IP/rút gọn trình duyệt + các sự kiện từ `listAdminAuditEvents()`, sắp xếp mới nhất lên đầu, tối đa 40 dòng).
    - Bắt lỗi kết nối DB trả `{ status: 503, body: { error: "Không thể kết nối cơ sở dữ liệu tài khoản. Vui lòng kiểm tra PostgreSQL." } }` (không lộ chuỗi kết nối hay stack trace).
  - `createUserByAdmin({ actor, body, deps })` và `patchUserByAdmin({ actor, body, deps })`: kiểm quyền `checkAdminAuth(actor)` trước tiên → validate payload → gọi `deps` → ghi `recordAdminAuditEvent` (không ghi mật khẩu!) → trả kết quả an toàn (`201` / `200`).

### 3. API Routes & Trang `/admin`
- **`app/api/admin/overview/route.js`** (tạo mới, `< 40` dòng):
  - `GET(request)`: đọc `getSessionUser(request.headers)`, gọi `getAdminOverviewForUser({ actor: user })`, trả `NextResponse.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store" } })`.
- **`app/api/admin/users/route.js`** (tạo mới, `< 95` dòng):
  - `POST(request)` và `PATCH(request)`:
    1. `validateAdminMutationHeaders(request)` (CSRF, Content-Type, Content-Length).
    2. `user = await getSessionUser(request.headers)` → `checkAdminAuth(user)` **trước khi đọc body**.
    3. `readBoundedAdminJsonBody(request)` → gọi `createUserByAdmin` / `patchUserByAdmin` → trả `NextResponse.json(..., { status, headers: { "Cache-Control": "no-store" } })`.
- **`app/admin/page.js`** (tạo mới, `< 115` dòng):
  - Server Component bọc `<Suspense>` (tương thích `cacheComponents: true` của Next.js 16).
  - `AdminContent`: đọc `user = await getSessionUser(await headers())`; chưa đăng nhập → `redirect("/login")`; nếu `!canAccessAdmin(user)` → **dừng ngay trên server, không gọi `getAdminOverviewForUser`**, trả giao diện chặn `403 — Khu vực chỉ dành cho Quản trị viên` gọn gàng (có nút `← Về bàn làm việc bác sĩ` dẫn về `"/"` và `<LogoutButton />`). Nếu đúng `admin` → nạp `getAdminOverviewForUser({ actor: user })` và render `<AdminWorkspace />`.
- **`app/page.js`** (sửa nhỏ, `< 130` dòng):
  - Trong thẻ `isAdmin` của `HomeContent`, thêm `Link` từ `"next/link"` dẫn tới `"/admin"` (`"Mở khu quản trị (/admin) →"`), giữ nguyên thông báo quản trị viên không xem ca khám.

### 4. Bộ Component Giao diện Khu Admin (`components/admin/*`, co giãn tỉ lệ `%` cho Website & Mobile `360px`)
- **`components/admin/admin-shell.js`** (`"use client"`, `< 175` dòng):
  - Khung giao diện lấy cảm hứng từ `phong-kham-demo.html`:
    - Desktop (`lg:`): lưới `lg:grid-cols-[240px_minmax(0,1fr)] min-h-dvh`; Sidebar trái có logo dấu cộng `✚ Phòng khám An Tâm · Quản trị hệ thống`, menu 3 phân hệ (`Tài khoản & Phiên`, `Ma trận quyền`, `Nhật ký truy cập`), thẻ cam kết `"Quản trị viên không truy cập ca khám"`, thông tin tài khoản đang đăng nhập.
    - Mobile (`< 1024px`, chuẩn `360px`): thanh Topbar gọn với nút `☰ Danh mục` bật/tắt menu ngăn kéo (drawer) mượt mà, nút `<LogoutButton />`, không tràn ngang (`min-w-0`).
    - Khung nội dung chính co giãn theo **tỉ lệ `%`**: `w-[94%] sm:w-[92%] xl:w-[90%] max-w-[1360px] mx-auto`, kèm 4 thẻ thống kê `stats` (`grid-cols-2 xl:grid-cols-4`) hiển thị Tổng tài khoản, Bác sĩ, Quản trị viên, Phiên hoạt động.
- **`components/admin/admin-workspace.js`** (`"use client"`, `< 175` dòng):
  - Điều phối state `activeTab` (`"accounts" | "permissions" | "logs"`), dữ liệu `overview`, lỗi kết nối `loadError`, nút `"↻ Làm mới"`, gọi `POST / PATCH /api/admin/users` + tải lại `GET /api/admin/overview` sau mỗi thao tác thành công, và hiển thị `<Toast message={toastMessage} />`.
- **`components/admin/accounts-panel.js`** (`"use client"`, `< 190` dòng):
  - Bố cục co giãn `%`: 1 cột `100%` trên Mobile, 2 cột tỉ lệ `58% : 42%` (`xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]`) trên màn hình lớn:
    - Cột trái: Tìm kiếm tên/email + lọc vai trò (`Tất cả`, `Bác sĩ`, `Quản trị viên`); hiển thị danh sách dạng thẻ 2 tầng trên Mobile `< 640px` và bảng chia cột `%` từ `sm:` trở lên. Tài khoản đang đăng nhập gắn badge `"Bạn"` và khóa `disabled` nút đổi vai trò / thu hồi phiên; tài khoản khác có nút đổi vai trò (`Chuyển sang Quản trị` / `Chuyển sang Bác sĩ`) và `Thu hồi phiên`.
    - Cột phải: Biểu mẫu `"Cấp tài khoản nội bộ"` (Họ tên, Email, Mật khẩu khởi tạo có nút Hiện/Ẩn tránh lỗi gõ Telex, Vai trò `Bác sĩ` / `Quản trị viên`) + hộp lưu ý phân tách quyền GĐ1.
- **`components/admin/permissions-matrix-panel.js`** (`"use client"`, `< 140` dòng):
  - Bộ chọn góc nhìn (`Tất cả vai trò`, `Bác sĩ`, `Quản trị viên`) + bảng **Ma trận quyền** (`Chức năng`, `Xem`, `Sửa`, `Duyệt`) bám sát `phong-kham-demo.html`, hiển thị thẻ gọn trên `360px` và bảng tỉ lệ `%` trên `sm:+`, tất cả gắn trạng thái thực thi `Fail-closed · Khóa bảo mật GĐ1` (chỉ đọc, giải thích rõ vì sao không thể mở quyền Admin xem ca khám hay Bác sĩ xem ca người khác).
- **`components/admin/access-log-panel.js`** (`"use client"`, `< 140` dòng):
  - Bộ lọc loại nhật ký (`Tất cả`, `Phiên đăng nhập`, `Thao tác quản trị`, `Cảnh báo 403`) + danh sách dòng thời gian (`.timeline`) hiển thị hành động, tài khoản, vai trò, thời gian, trình duyệt rút gọn & IP đã che, kèm banner cam kết bảo mật không lưu tên bệnh nhân hay nội dung ca khám.

### 5. Kiểm thử tự động
- **`test/admin-service.test.js`** (tạo mới, `< 195` dòng):
  - Kiểm tra `401` (chưa đăng nhập) và `403` (`role: "doctor"`) cho cả `getAdminOverviewForUser`, `createUserByAdmin`, `patchUserByAdmin` — chứng minh spy DB `queryCalls === 0` khi không đủ quyền.
  - Kiểm tra `validateAdminMutationHeaders`: chặn `Sec-Fetch-Site: cross-site` (`403`), chặn `Origin` khác `Host` (`403`), chặn sai `Content-Type` (`415`), chặn `Content-Length` quá `16KB` (`413`), cho qua request same-origin hợp lệ.
  - Kiểm tra lọc trắng DTO chống lộ bí mật: giả lập mock DB cố tình trả thêm `password: "HASH_BI_MAT"`, `token: "TOKEN_BI_MAT"`, `accessToken: "ACCESS_BI_MAT"` → xác nhận JSON kết quả trả về **không chứa** bất kỳ khóa hay giá trị bí mật nào.
  - Kiểm tra chặn admin tự hạ quyền hoặc tự thu hồi phiên của chính mình (`400`, DB không bị gọi).
  - Kiểm tra tạo tài khoản mới (`201`), trùng email (`409`), đổi vai trò tài khoản khác (`200`), thu hồi phiên (`200`) và nhật ký `audit-memory` không chứa mật khẩu thuần.
  - Kiểm tra `ADMIN_PERMISSION_MATRIX` khớp 100% với `canViewCase` và `canAccessAdmin`.

## Tiêu chí nghiệm thu
1. `canAccessAdmin(user)` hoạt động `fail-closed` chuẩn xác và toàn bộ test cũ của `canViewCase` vẫn PASS.
2. Bác sĩ (`role === "doctor"`) vào `/admin` bị chặn ngay ở Server Component trước khi query DB; gọi `/api/admin/overview` hay `/api/admin/users` đều bị chặn `403` kèm `Cache-Control: no-store`.
3. Các API thay đổi dữ liệu (`POST`/`PATCH /api/admin/users`) chống CSRF, giới hạn payload `<= 16KB`, kiểm quyền trước khi đọc stream body, và chặn admin tự hạ quyền/tự khóa phiên của chính mình.
4. Không lộ `account.password`, `accessToken`, `refreshToken`, `idToken`, `session.token` ở cả câu query Drizzle lẫn DTO trả về; không lưu hay log mật khẩu, tên bệnh nhân, nội dung khám.
5. Giao diện `/admin` bám chuẩn `phong-kham-demo.html`, co giãn tỉ lệ `%` mượt từ Desktop xuống Mobile `360px` không thanh cuộn ngang, không sửa các file thuộc nhánh `t7c-sua-mat-css`, mọi file `< 200` dòng.
6. `npm run lint`, `npm test`, `npm run build` đều PASS 100%.

## Lỗi cần sửa
(chưa có)
