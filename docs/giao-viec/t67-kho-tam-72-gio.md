# T67: kho lưu tạm 72 giờ cho nguồn ca khám (ảnh ghi chú, phiếu XN, lời thoại)

## Vấn đề
Connector Claude (T70–T71) cần lấy ảnh ghi chú, phiếu xét nghiệm và lời thoại của một ca. Hiện website nhận tệp rồi bỏ, lời thoại chỉ nằm trên trình duyệt. Người dùng đã đồng ý (25/12/2026) lưu tạm tối đa 72 giờ rồi tự xoá. Việc này chỉ làm tầng lưu trữ ở server; chưa có route, chưa có giao diện.

## Cần làm
1. `lib/db/schema.js`: thêm bảng `case_source_temp`:
   - `id` text khoá chính (`cst_<uuid>`), `user_id` text khoá ngoại tới `user.id` (`onDelete: "cascade"`), `case_id` text.
   - `kind` text, check chỉ nhận `ghi_chu` | `phieu_xn` | `loi_thoai`; `seq` integer 0–4 (thứ tự tệp; lời thoại luôn 0).
   - `mime` text (`image/jpeg` | `image/png` | `image/webp` | `application/pdf` | `text/plain`), `byte_size` integer.
   - `data` bytea: nội dung ĐÃ MÃ HOÁ (xem mục 2). Drizzle: dùng `customType` cho bytea nếu chưa có sẵn.
   - `created_at`, `expires_at` timestamp not null.
   - Unique (`user_id`, `case_id`, `kind`, `seq`) để lưu lại thì ghi đè; index `expires_at`.
   - Cập nhật comment đầu file schema (đang liệt kê các bảng).
2. `lib/temp-sources/crypto.js`: mã hoá/giải mã AES-256-GCM bằng `node:crypto`, khoá 32 byte lấy từ `env.TEMP_SOURCE_KEY` (base64). Thiếu hoặc sai độ dài khoá thì ném lỗi cố định, không lộ khoá. Mỗi bản ghi một IV 12 byte ngẫu nhiên; lưu `iv | tag | ciphertext` trong `data`.
3. `lib/temp-sources/constants.js`: `TEMP_SOURCE_TTL_HOURS = 72`; cho phép ghi đè bằng `env.TEMP_SOURCE_TTL_MINUTES` CHỈ khi `NODE_ENV !== "production"` (để thử hết hạn nhanh). Giới hạn: tối đa 5 tệp mỗi loại, mỗi tệp ≤ 5 MB, lời thoại ≤ 128 KB.
4. `lib/temp-sources/temp-queries.js` (giống kiểu `lib/handwriting-notes/notes-queries.js`, mọi câu lệnh khoá theo `userId` + `caseId`):
   - `upsertSource({ userId, caseId, kind, seq, mime, bytes })` → mã hoá rồi lưu, đặt `expires_at`; trả `{ expiresAt }`.
   - `listSources({ userId, caseId })` → chỉ metadata (kind, seq, mime, byteSize, expiresAt), KHÔNG giải mã.
   - `readSources({ userId, caseId, kind })` → giải mã, chỉ dòng `expires_at > now()`.
   - `deleteSourcesForCase({ userId, caseId })`, `purgeExpired()` → trả số dòng đã xoá.
   - Xuất `tempSourceStore` gom các hàm trên.
5. `lib/temp-sources/temp-service.js`: hàm nghiệp vụ nhận `{ user, ..., store }` (để test bằng bộ nhớ giả như `notes-service.js`): kiểm `checkOcrDoctorAuth` + `getCaseForUser` (canViewCase) trước mọi thao tác; gọi `store.purgeExpired()` trước mỗi lần đọc. Lỗi DB trả 503 thông điệp cố định.
6. `scripts/xoa-nguon-tam.mjs`: chạy `purgeExpired()` một lần rồi thoát; in ra đúng 1 dòng số bản đã xoá (không in nội dung). Thêm script `"temp:purge"` vào `package.json`.
7. `AGENTS.md`, mục "Tháng đầu": thêm ngoại lệ thứ hai: bảng `case_source_temp` (và `hsba_draft` ở T69) lưu tạm tối đa 72 giờ, mã hoá, tự xoá, xoá ngay khi bác sĩ duyệt, không đưa vào bản sao lưu (`pg_dump --exclude-table-data`), chỉ dùng dữ liệu giả cho tới khi người phụ trách pháp lý duyệt.
8. Tài liệu vận hành: `docs/04-van-hanh/huong-dan-khoi-tao.md` thêm cách tạo `TEMP_SOURCE_KEY` (`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`); `docs/04-van-hanh/trien-khai-vps.md` thêm cron chạy `npm run temp:purge` mỗi giờ; `docs/04-van-hanh/sao-luu-va-khoi-phuc.md` thêm cờ `--exclude-table-data=case_source_temp --exclude-table-data=hsba_draft` vào lệnh `pg_dump` mẫu và ghi rõ 2 bảng này cố ý KHÔNG sao lưu (tệp `.env` chứa khoá `TEMP_SOURCE_KEY` vẫn lưu riêng như tài liệu đã ghi). `.env.example`: thêm `TEMP_SOURCE_KEY=` và `TEMP_SOURCE_TTL_MINUTES=` (để trống).

## Cấm
Không ghi tệp ra đĩa (giữ test quét `writeFile`/`createWriteStream`). Không log nội dung, tên tệp hay khoá. Không thêm thư viện. Không sửa route hay giao diện (để T68). Mỗi file code dưới 200 dòng. Không commit, push, tạo PR.

## Test (`test/temp-sources.test.js`, dưới 200 dòng, `node:test`)
- Mã hoá rồi giải mã ra đúng bytes; đổi 1 byte ciphertext thì giải mã báo lỗi; thiếu khoá báo lỗi cố định.
- Service với store giả: `bacsi1` lưu và đọc được ca CA-001; `bacsi1` đọc CA-004 (của bacsi2) bị 403; admin bị 403; chưa đăng nhập 401.
- Dòng có `expiresAt` đã qua không được trả ra; `purgeExpired` được gọi trước khi đọc.
- Quá 5 tệp hoặc tệp > 5 MB bị 400.

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt. `npm run db:push` tạo được bảng trên máy dev. Test cũ vẫn PASS.
