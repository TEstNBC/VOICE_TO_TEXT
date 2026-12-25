# Kế hoạch T67: kho lưu tạm 72 giờ (chỉ tầng server)

Người dùng duyệt ngày 25/12/2026. Brief gốc: `docs/giao-viec/t67-kho-tam-72-gio.md`. Chỗ nào khác brief thì theo tệp này.

## Mục tiêu

Bảng `case_source_temp` (mã hoá AES-256-GCM), service kiểm quyền theo bác sĩ và ca, script dọn bản quá hạn, tài liệu vận hành. Không có route, giao diện hay thư viện mới.

## Luật cho người viết code

- Chỉ sửa file, làm liền một mạch tới khi xong. Không đọc `.env*` (trừ `.env.example`), không đọc `node_modules`, không đọc ngoài thư mục này. Không gọi `codex_delegate`. Không commit, push.
- Import trong `lib/temp-sources/` và script là đường dẫn tương đối có đuôi `.js`; node thuần không hiểu alias `@/`.
- Mỗi tệp code dưới 200 dòng. Comment tiếng Việt ở chỗ quan trọng. Trong `lib/` không có `console.*`, `writeFile`, `createWriteStream`.

## Việc từng tệp

### 1. `lib/db/schema.js` (sửa)
- Thêm `customType` vào import; `const bytea = customType({ dataType() { return "bytea"; } });`.
- Thêm `caseSourceTemp` ở CUỐI tệp: `id` text khoá chính; `user_id` khoá ngoại tới `user.id`, `onDelete: "cascade"`; `case_id`, `kind`, `mime` text; `seq`, `byte_size` integer; `data` bytea; `created_at`, `expires_at` timestamp. Tất cả `notNull()`, không `defaultNow()` (Node đặt giờ).
- Unique index `case_source_temp_user_case_kind_seq_idx` (`user_id`, `case_id`, `kind`, `seq`); index `case_source_temp_expires_at_idx`.
- Check theo mẫu `agentRun`: `case_source_temp_kind_check` (`ghi_chu`, `phieu_xn`, `loi_thoai`); `case_source_temp_seq_check` (`seq between 0 and 4 and (kind <> 'loi_thoai' or seq = 0)`).
- Cập nhật comment đầu tệp đang liệt kê các bảng.

### 2. `lib/temp-sources/constants.js` (mới)
- `TEMP_SOURCE_TTL_HOURS = 72`, `TEMP_SOURCE_KINDS`; `TEMP_SOURCE_MAX_FILES = OCR_MAX_FILES`, `TEMP_SOURCE_MAX_FILE_BYTES = OCR_MAX_FILE_BYTES` (từ `../ocr/constants.js`); `TEMP_SOURCE_MAX_TRANSCRIPT_BYTES = 128 * 1024`.
- Mime theo loại: `ghi_chu`, `phieu_xn` dùng `OCR_ALLOWED_MIME_TYPES`; `loi_thoai` chỉ `text/plain`.
- `resolveTempSourceTtlMs(env)`: production luôn 72 giờ. Ngoài production chỉ nhận chuỗi số nguyên 1 đến 4320 phút ở `TEMP_SOURCE_TTL_MINUTES`; giá trị khác đều về 72 giờ.

### 3. `lib/temp-sources/crypto.js` (mới, T69 dùng lại)
- `encryptBytes(bytes, { env, aad })` trả Buffer `iv(12) | tag(16) | ciphertext`; `decryptBytes(data, { env, aad })` trả Buffer. IV ngẫu nhiên mỗi lần, `authTagLength: 16`, `data` dưới 28 byte thì báo lỗi.
- `aad` là chuỗi bắt buộc. Một hàm chung dựng AAD cho cả ghi và đọc: `JSON.stringify(["case_source_temp", userId, caseId, kind, seq, mime])`.
- Khoá `env.TEMP_SOURCE_KEY`: trim, khớp `/^[A-Za-z0-9+/]{43}=$/`, giải ra đúng 32 byte.
- Mọi lỗi ném `Error` thông điệp cố định, không gắn lỗi gốc, không lộ khoá.

### 4. `lib/temp-sources/temp-queries.js` (mới, mẫu `lib/handwriting-notes/notes-queries.js`)
- `upsertSource({ userId, caseId, kind, seq, fileCount, mime, bytes })` trả `{ expiresAt }`. Mã hoá trước, rồi trong `db.transaction`: (a) insert kèm `onConflictDoUpdate` theo 4 cột unique, set `mime, byteSize, data, createdAt, expiresAt` (tính lại 72 giờ từ lần lưu mới nhất); (b) xoá dòng cùng user, ca, loại có `seq >= fileCount` để ảnh cũ thừa không sót lại.
- `byteSize` là kích thước trước mã hoá; `id` là `cst_${randomUUID()}`.
- `listSources({ userId, caseId })`: không select `data`, lọc hạn, sắp theo kind, seq.
- `readSources({ userId, caseId, kind })`: lọc hạn, sắp theo seq, trả `{ kind, seq, mime, byteSize, expiresAt, bytes }`.
- `deleteSourcesForCase({ userId, caseId })` và `purgeExpired()` trả số dòng qua `.returning({ id })`. `purgeExpired` là hàm duy nhất không khoá theo user và ca.
- So hạn bằng `gt`/`lte` với `new Date()` của Node, KHÔNG dùng `now()` của SQL (cột không timezone, sẽ lệch múi giờ).
- Xuất `tempSourceStore` gom 5 hàm.

### 5. `lib/temp-sources/temp-service.js` (mới, mẫu `lib/handwriting-notes/notes-service.js`)
- Không import `temp-queries.js` hay `lib/db`; `store` luôn được truyền vào.
- Guard như `notes-service.js`: `checkOcrDoctorAuth(user, "lưu tạm nguồn ca khám")` rồi `getCaseForUser(user, caseId)`.
- Bốn hàm trả `{ status, body }`: `saveTempSource({ user, caseId, kind, seq, fileCount, mime, bytes, store })` → `{ saved: true, expiresAt }`; `listTempSources({ user, caseId, store })` → `{ sources }` chỉ metadata; `readTempSources({ user, caseId, kind, store })` → `{ sources }` có `bytes`, chỉ dùng trong server; `deleteTempSources({ user, caseId, store })` → `{ deletedCount }`.
- 400 khi loại lạ, mime không hợp loại, `bytes` không phải `Uint8Array` hoặc rỗng, quá dung lượng, `fileCount` ngoài 1 đến 5, `seq` không phải số nguyên trong `0..fileCount-1`. Lời thoại bắt buộc `seq = 0`, `fileCount = 1`.
- List và read: `await store.purgeExpired()` rồi mới đọc, cùng một `try`; dọn lỗi thì trả 503 và không đọc. Service lọc lại hạn một lần nữa.
- `catch` không dùng biến lỗi, trả 503 thông điệp cố định.

### 6. `scripts/xoa-nguon-tam.mjs` (mới) và `package.json`
- Cách nạp env và đóng pool theo `scripts/seed-demo.js`. `"temp:purge": "node --env-file=.env scripts/xoa-nguon-tam.mjs"`.
- Thành công in đúng 1 dòng `Đã xoá N bản nguồn tạm quá hạn.` Lỗi in 1 câu cố định và `process.exitCode = 1`. Luôn `await pool.end()` trong `finally`. KHÔNG in `error.message` (có thể kèm câu SQL).

### 7. Test
- `test/temp-sources.test.js` (mới, dưới 200 dòng, `node:test`, mẫu `makeStore` ở `test/handwriting-notes.test.js`), khoá giả từ `randomBytes(32)`; phủ tiêu chí 1 đến 11.
- `test/handwriting-notes.test.js` (khoảng dòng 116-122): chỉ cắt đúng bảng, giữ nguyên các assert: `const start = schema.indexOf('"handwriting_note"'); const table = schema.slice(start, schema.indexOf("\n);", start));` (đọc tệp có thể là CRLF thì chuẩn hoá trước).

### 8. `AGENTS.md`, chỉ mục "Tháng đầu"
Đổi "Ngoại lệ duy nhất" thành "Ngoại lệ 1", thêm nguyên văn:
> Ngoại lệ 2: nguồn ca khám lưu tạm cho connector Claude (bảng `case_source_temp`, và `hsba_draft` từ T69). Mã hoá, hết hạn sau tối đa 72 giờ kể từ lần lưu, tự xoá, xoá ngay khi bác sĩ duyệt, không đưa vào bản sao lưu (`pg_dump --exclude-table-data`). Chỉ dùng dữ liệu giả cho tới khi người phụ trách pháp lý duyệt.

### 9. Tài liệu và cấu hình mẫu
- `.env.example`: `TEMP_SOURCE_KEY=`, `TEMP_SOURCE_TTL_MINUTES=` để trống, kèm comment (cờ phút chỉ có tác dụng ngoài production).
- `docs/04-van-hanh/huong-dan-khoi-tao.md`: lệnh tạo khoá trong brief; đổi khoá thì bản tạm cũ không đọc được nữa.
- `docs/04-van-hanh/trien-khai-vps.md` (giữ dưới 200 dòng): 2 biến mới và cron `7 * * * * { cd <duong-dan-du-an> && timeout 120 /usr/bin/npm run --silent temp:purge || echo "LOI temp:purge ma $?"; } 2>&1 | logger -t tro-ly-bac-si-temp`, đặt bằng tài khoản chạy app; kiểm đường dẫn bằng `which npm`. Ghi rõ: đúng 72 giờ là không đọc được, dòng mã hoá bị xoá hẳn ở lần đọc hoặc lần cron kế tiếp, trễ tối đa khoảng 1 giờ.
- `docs/04-van-hanh/sao-luu-va-khoi-phuc.md`: thêm `--exclude-table-data=case_source_temp --exclude-table-data=hsba_draft` vào CẢ HAI lệnh `pg_dump`; ghi rõ cố ý không sao lưu 2 bảng; sửa câu "ngoại lệ duy nhất" và câu "hệ thống không lưu các tệp này" cho đúng; thêm `TEMP_SOURCE_KEY` vào danh sách bí mật; ghi chú khôi phục xong kho tạm rỗng, snapshot cả VPS vẫn chứa dữ liệu tạm đã mã hoá.
- `scripts/README.md`: 1 dòng cho script mới.

## Tiêu chí nghiệm thu

Test tự động:
1. Mã hoá rồi giải mã ra đúng bytes; hai lần mã hoá cùng nội dung cho kết quả khác nhau.
2. Đổi 1 byte ciphertext hoặc bất kỳ trường nào trong AAD thì giải mã báo lỗi.
3. Khoá thiếu, sai base64, sai độ dài: lỗi cố định, không chứa giá trị khoá.
4. TTL: rỗng, `abc`, `0`, `-5`, `1.5`, `99999` ra 72 giờ; `2` ra 2 phút khi dev, 72 giờ khi production.
5. `bacsi1` lưu, liệt kê, đọc, xoá được CA-001; CA-004 là 403; admin 403; chưa đăng nhập 401; CA-999 là 404. Ca bị chặn không gọi store.
6. `seq = 5`, `fileCount = 6`, `seq >= fileCount`, tệp trên 5 MB, lời thoại trên 128 KB, mime sai loại, bytes rỗng: 400. Đúng 5 MB: 200.
7. `saveTempSource` chuyển đúng `fileCount` xuống store.
8. Store giả trả dòng hết hạn thì service không trả ra; `purgeExpired` được gọi trước list và read.
9. `purgeExpired` ném lỗi: 503, hàm đọc không được gọi, body không có lỗi gốc.
10. Kết quả list không có `bytes` hay `data`.
11. Quét tĩnh: `temp-queries.js` không có `now()` của SQL, không `console.`; mọi truy vấn trừ `purgeExpired` có điều kiện `userId` và `caseId`; service không import `lib/db`.

Chạy tay (Claude làm):
12. lint, test, build đạt; mọi tệp code tạo hoặc sửa dưới 200 dòng.
13. `npm run db:push` tạo bảng với đủ unique, index, 2 check, khoá ngoại cascade.
14. DB dev, dữ liệu giả: lưu 5 tệp rồi lưu lại với `fileCount = 2` thì còn đúng seq 0-1, đọc lại đúng bytes.
15. `npm run --silent temp:purge` in đúng 1 dòng, tự thoát mã 0, chỉ xoá dòng quá hạn; không kết nối được DB thì mã thoát 1, không in SQL.
16. `pg_dump` với 2 cờ chạy mã 0 khi chưa có `hsba_draft`; bản dump không có `TABLE DATA` của `case_source_temp`.
17. `git diff` không có route, component, hook hay dependency mới.

## Để lại cho việc sau

- T68: POST gửi thêm `fileCount`; sửa câu "không lưu tệp trên máy chủ" ở `handwriting-source.js` và `lab-source.js`; không đưa kết quả `readTempSources` ra trình duyệt.
- T68: yêu cầu cũ đến muộn có thể đưa ảnh đã bỏ quay lại kho (gửi 5 ảnh rồi gửi lại 2 trong khi ảnh thứ 5 còn đang tải). Phải chờ lượt gửi cũ kết thúc rồi mới gửi lượt mới, chỉ báo "đã lưu" khi đủ mọi tệp; muốn chắc chắn thì thêm mã lượt gửi.
- T69: thêm `hsba_draft` vào phần dọn; dùng lại cờ `AI_API_ENABLED` của T66 thay vì thêm cờ mới.

## Lượt 2: phần còn thiếu

Lượt 1 dừng giữa chừng vì hết lượt dùng. Việc 1 đến 6 ĐÃ XONG và đã soát, giữ nguyên, không viết lại. Chỉ làm nốt theo thứ tự:

1. Việc 7: `test/handwriting-notes.test.js` (đang đỏ ở test "bảng chỉ lưu văn bản"), rồi `test/temp-sources.test.js`.
2. Việc 8: `AGENTS.md`.
3. Việc 9: `.env.example` (vừa có thêm `AI_API_ENABLED` từ `main`, giữ nguyên), 3 tài liệu trong `docs/04-van-hanh/`, `scripts/README.md`.
4. `lib/db/schema.js`: `const bytea` đang chen trước câu comment tổng quan "Lưu 4 bảng xác thực..."; chuyển `bytea` xuống ngay trên `caseSourceTemp`, kèm một dòng comment.
