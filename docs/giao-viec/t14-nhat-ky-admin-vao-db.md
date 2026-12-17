# Giao việc T14: lưu nhật ký khu quản trị vào PostgreSQL

Người giao: Claude Code (theo yêu cầu của người dùng). Người nhận: Antigravity.
Đọc `AGENTS.md` trước (luật chung: tiếng Việt, một việc nhỏ, dữ liệu giả, không thêm thư viện, không push `main`, không tự merge).

## 1. Vấn đề
Nhật ký quản trị (đổi vai trò, thu hồi phiên, tạo tài khoản, cảnh báo 403 khi bác sĩ gõ `/admin` hoặc gọi API admin) hiện chỉ nằm trong bộ đệm RAM: `lib/admin/audit-memory.js` (tối đa 50 mục, biến `globalThis`). Mất khi khởi động lại server và không dùng chung giữa nhiều tiến trình. Cần lưu bền vào PostgreSQL.

## 2. Phạm vi
- Làm: bảng mới, ghi sự kiện vào DB, đọc nhật ký từ DB cho trang `/admin` và `GET /api/admin/overview`.
- KHÔNG làm: lưu ca khám, lưu mật khẩu, đổi giao diện, đổi quyền, đổi Better Auth, thêm thư viện.
- Nhật ký chỉ chứa: hành động, email người thao tác, nhãn đích (email/endpoint), mô tả ngắn, mức (tone), thời gian. Tuyệt đối không có mật khẩu, token, nội dung khám, tên bệnh nhân.

## 3. Thiết kế đã chốt (làm theo, không tự đổi)

### 3.1 Bảng `admin_audit_log` trong `lib/db/schema.js`
| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` | text, primary key | dùng id đã sinh bởi `recordAdminAuditEvent` (`audit_<ms>_<seq>`) |
| `category` | text, not null | `"admin"` hoặc `"security"` |
| `action` | text, not null | |
| `actor_email` | text, not null | |
| `actor_role` | text, not null | |
| `target_label` | text, not null, default `""` | |
| `detail` | text, not null, default `""` | |
| `tone` | text, not null | `"info"`, `"ok"`, `"alert"` |
| `created_at` | timestamp, not null, default now | thêm index trên cột này |

Không đặt khóa ngoại tới `user` (nhật ký phải còn dù tài khoản bị xóa). Sửa comment đầu `schema.js` ("Chỉ lưu 4 bảng xác thực...") cho đúng: nay có thêm bảng nhật ký, vẫn chưa lưu ca khám.

### 3.2 Migration
Dự án dùng `drizzle-kit push` (script `npm run db:push`), KHÔNG có thư mục migration. Giữ cách này, không thêm công cụ khác:
1. Thêm bảng vào `schema.js`.
2. Khởi động PostgreSQL: `docker compose up -d`.
3. Chạy `npm run db:push`. Nếu drizzle-kit hỏi xác nhận xóa/cắt dữ liệu của bảng nào đã có (`user`, `session`, `account`, `verification`) thì chọn KHÔNG và dừng lại báo cáo. Chỉ được tạo bảng mới.
4. Cập nhật `README.md` (mục tạo bảng: "4 bảng" thành "5 bảng" nếu có nhắc) và `docs/nhat-ky.md`.

### 3.3 Ghi sự kiện: giữ API đồng bộ, thêm "người ghi bền"
- Giữ nguyên chữ ký `recordAdminAuditEvent(...)` (đồng bộ, trả entry) và bộ đệm RAM trong `audit-memory.js` (test hiện có phụ thuộc vào nó).
- Thêm `setAdminAuditPersister(fn)` trong `audit-memory.js`: sau khi đẩy vào RAM, nếu đã đăng ký `fn` thì gọi `fn(entry)` kiểu "bắn và quên": bọc `Promise.resolve().then(...).catch(() => {})`, lỗi DB KHÔNG được làm hỏng thao tác chính và KHÔNG được log nội dung.
- Tạo `lib/admin/audit-persist.js` (chỉ dùng phía server): hàm `persistAuditEvent(entry)` insert vào `admin_audit_log` (`onConflictDoNothing` theo `id`), rồi xóa bản ghi cũ hơn 90 ngày (hằng số `AUDIT_RETENTION_DAYS = 90`, nêu rõ trong comment đây là mặc định để người dùng quyết định lại). Cuối file gọi `setAdminAuditPersister(persistAuditEvent)`.
- QUAN TRỌNG: chỉ `import "@/lib/admin/audit-persist"` ở tầng ứng dụng: `app/admin/page.js`, `app/api/admin/users/route.js`, `app/api/admin/overview/route.js`. TUYỆT ĐỐI không import ở `lib/admin/admin-service.js` hay `audit-memory.js`, để unit test (`node --test`) không bao giờ ghi vào DB thật.

### 3.4 Đọc nhật ký
- Thêm `queryAdminAuditEvents()` vào `lib/admin/admin-queries.js`: chọn tường minh các cột, `orderBy desc(created_at)`, `limit 40`, trả mảng cùng hình dạng với entry của `audit-memory` (`id, category, action, actorEmail, actorRole, targetLabel, detail, tone, createdAt` dạng chuỗi ISO).
- Trong `getAdminOverviewForUser` (`lib/admin/admin-service.js`): dùng dep tùy chọn `deps.queryAdminAuditEvents`. Chỉ gọi khi dep được truyền vào (để test cũ không đụng DB). Nếu gọi thất bại thì dùng `listAdminAuditEvents()` (RAM) như cũ. Khi có cả hai nguồn, gộp và khử trùng theo `id` rồi sắp xếp giảm dần theo thời gian, cắt 40.
- `app/admin/page.js` và `app/api/admin/overview/route.js` truyền `deps: { queryAdminAuditEvents }` (import từ `admin-queries.js`) khi gọi service.
- GIỚI HẠN DÒNG: `lib/admin/admin-service.js` đang 199/200 dòng. Không được làm nó dài thêm: đưa logic gộp/khử trùng vào file mới (ví dụ `lib/admin/audit-merge.js`) và chỉ sửa tối thiểu trong service.

## 4. Kiểm thử bắt buộc
- Unit test cho hàm gộp/khử trùng/sắp xếp/cắt 40 (file mới, deps giả, không DB).
- Test `recordAdminAuditEvent`: có persister thì được gọi đúng 1 lần với entry; persister ném lỗi hoặc reject thì `recordAdminAuditEvent` vẫn trả entry bình thường và không ném.
- Test service: truyền `queryAdminAuditEvents` giả (thành công, và ném lỗi để kiểm tra fallback RAM).
- Mọi test cũ giữ nguyên và xanh. Không test nào được ghi vào DB thật.
- Thử thật trên DB demo (cổng 3000): đổi role một tài khoản demo rồi đổi lại, khởi động lại server, mở `/admin` > Nhật ký: sự kiện vẫn còn. Đối chiếu bằng `SELECT` rằng bảng không chứa mật khẩu/token.

## 5. Tiêu chí nghiệm thu
1. Bảng `admin_audit_log` tồn tại, bốn bảng cũ không đổi dữ liệu.
2. Sau khởi động lại server, nhật ký cũ vẫn hiện ở `/admin`.
3. Tắt PostgreSQL thì `/admin` vẫn không sập (fallback RAM, hoặc thông báo lỗi DB như hiện nay), thao tác admin không bị lỗi vì không ghi được nhật ký.
4. `npm run lint` sạch (không cảnh báo), `npm test` xanh, `npm run build` đạt.
5. Mọi file mới hoặc sửa dưới 200 dòng, comment tiếng Việt, không thêm thư viện, không `tailwind.config.js`.
6. Giao diện `/admin` ở 360px không đổi.

## 6. Quy trình bàn giao
- Làm trên nhánh `t14-nhat-ky-admin-vao-db` (đã tạo sẵn từ `main`, đang trống). Không làm trên `main`.
- Commit khi lint, test, build đạt; thêm dòng cuối commit: `Co-Authored-By: Antigravity <noreply@google.com>`.
- Push nhánh và tạo Pull Request vào `main` (`gh pr create`). KHÔNG tự merge, KHÔNG deploy.
- Trong mô tả PR nêu rõ: kết quả `db:push`, những gì đã thử trên DB thật, điều gì chưa kiểm tra được.
- Xong thì báo cho người dùng để nhờ Claude Code review độc lập (không tự báo "xong" khi chưa có review).
