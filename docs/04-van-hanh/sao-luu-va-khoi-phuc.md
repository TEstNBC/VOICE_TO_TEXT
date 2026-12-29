# Sổ tay sao lưu và khôi phục PostgreSQL

Tài liệu này mô tả phạm vi sao lưu, lệnh mẫu `pg_dump`/`pg_restore`, lịch trình và quy trình thử khôi phục cho ứng dụng **Trợ lý bác sĩ**. Mọi đường dẫn như `<thu-muc-sao-luu>`, `<noi-luu-ngoai-vps>` là chỗ giữ chỗ để điền theo hạ tầng thật.

> **Ràng buộc bắt buộc trước khi dùng dữ liệu thật (`AGENTS.md`):**
> Tháng đầu (15/12/2026–14/1/2027) chỉ dùng dữ liệu giả và chưa lưu ca khám vào database (Ngoại lệ 1: bảng `handwriting_note` khi bác sĩ chủ động bấm "Lưu văn bản", không lưu ảnh/PDF gốc hay tên tệp; Ngoại lệ 2: bảng `case_source_temp` và `hsba_draft` từ T69 lưu tạm tối đa 72 giờ, mã hóa, tự xóa và cố ý không đưa vào bản sao lưu). **Trước khi đưa dữ liệu bệnh nhân thật vào hệ thống, bắt buộc phải chốt thời hạn tự xóa dữ liệu — tính cả các bản sao lưu — và được người phụ trách pháp lý duyệt.**

## 1. Cái gì cần sao lưu và cái gì phải tách riêng

### Cần sao lưu từ PostgreSQL (`tro_ly_bac_si`, theo `lib/db/schema.js`)
- **Tài khoản và phân quyền Better Auth**: các bảng `user` (gồm cột `role`: `doctor`/`admin`), `account`, `session`, `verification`.
- **Nhật ký quản trị**: bảng `admin_audit_log` (vết thao tác quản trị và cảnh báo 403).
- **Văn bản chữ viết tay đã lưu**: bảng `handwriting_note` (chỉ văn bản bác sĩ chủ động bấm Lưu, khóa theo bác sĩ + mã ca).
- **Metadata vận hành chuỗi agent**: bảng `agent_run`, `agent_step` (chỉ mã trạng thái, thời lượng, token, mã lỗi ngắn; không lưu nội dung khám).

### Cố ý KHÔNG sao lưu dữ liệu tạm và các thành phần phải tách riêng
- **Bảng kho lưu tạm (`case_source_temp`, `hsba_draft` từ T69)**: cố ý loại trừ dữ liệu khỏi `pg_dump` bằng cờ `--exclude-table-data=case_source_temp --exclude-table-data=hsba_draft` (chỉ giữ cấu trúc bảng) để dữ liệu tạm tối đa 72 giờ không tồn lưu dài ngày trong bản sao lưu.
- **Tệp `.env`**: chứa `BETTER_AUTH_SECRET`, `DATABASE_URL`, `TEMP_SOURCE_KEY` và các khóa API (`SONIOX_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `FPT_AI_API_KEY`, `FPT_LLM_API_KEY`).
  - Lưu `.env` riêng trong kho quản lý bí mật (password manager) của quản trị viên, có kiểm soát truy cập riêng.
  - **Không** nén `.env` chung vào tệp sao lưu database và không đưa lên Git, để nếu lộ bản sao lưu DB cũng không lộ khóa API, khóa ký phiên hay khóa giải mã kho tạm.
- **Tệp âm thanh và tệp nguồn tạm**: hệ thống không lưu tệp âm thanh trên máy chủ; ảnh ghi chú, phiếu xét nghiệm và lời thoại chỉ lưu tạm tối đa 72 giờ ở dạng mã hóa trong `case_source_temp` và cố ý không sao lưu.

## 2. Lệnh `pg_dump` và `pg_restore` mẫu

Các lệnh dưới đây chạy tại thư mục dự án trên VPS, đi qua container `postgres` trong `docker-compose.yml` (`postgres:16-alpine`, user `postgres`, database `tro_ly_bac_si`).

### Sao lưu bằng `pg_dump` (định dạng nén `-Fc`)

```bash
# Tạo thư mục chứa bản sao lưu ngoài thư mục mã nguồn (chỉ cần chạy lần đầu)
mkdir -p <thu-muc-sao-luu>

# Đặt quyền thư mục sao lưu chỉ cho chủ sở hữu truy cập
chmod 700 <thu-muc-sao-luu>

# Tạo tệp mới với quyền chặt ngay từ đầu (umask 077), rồi xuất database ra tệp nén (loại trừ dữ liệu 2 bảng tạm)
umask 077
docker compose exec -T postgres pg_dump -U postgres -d tro_ly_bac_si --exclude-table-data=case_source_temp --exclude-table-data=hsba_draft -Fc > <thu-muc-sao-luu>/tro_ly_bac_si_$(date +%Y%m%d_%H%M).dump

# Giới hạn quyền đọc tệp sao lưu chỉ cho chủ sở hữu
chmod 600 <thu-muc-sao-luu>/tro_ly_bac_si_*.dump
```

### Khôi phục bằng `pg_restore`

> Cảnh báo: **không** chạy `pg_restore --clean` thẳng vào database đang phục vụ bác sĩ khi chưa dừng ứng dụng và chưa sao lưu hiện trạng.

```bash
# Dừng dịch vụ web trước khi khôi phục lên database chính (bỏ qua nếu khôi phục vào DB thử)
sudo systemctl stop tro-ly-bac-si

# Tạo bản sao lưu hiện trạng ngay trước khi ghi đè để phòng cần quay lại (loại trừ dữ liệu 2 bảng tạm)
docker compose exec -T postgres pg_dump -U postgres -d tro_ly_bac_si --exclude-table-data=case_source_temp --exclude-table-data=hsba_draft -Fc > <thu-muc-sao-luu>/truoc_khi_khoi_phuc_$(date +%Y%m%d_%H%M).dump

# Xóa 2 bảng tạm trước: khóa ngoại của chúng chặn việc thay bảng user, khiến khôi phục từ bản sao lưu cũ bị dở dang
docker compose exec -T postgres psql -U postgres -d tro_ly_bac_si -c "DROP TABLE IF EXISTS case_source_temp, hsba_draft;"

# Nạp bản sao lưu vào database đích (xóa đối tượng cũ trước khi tạo lại)
docker compose exec -T postgres pg_restore -U postgres -d tro_ly_bac_si --clean --if-exists < <thu-muc-sao-luu>/<ten-tep-sao-luu>.dump

# Khởi động lại dịch vụ web sau khi khôi phục xong
sudo systemctl start tro-ly-bac-si
```

> Lưu ý sau khi khôi phục: kho lưu tạm (`case_source_temp`, `hsba_draft`) sẽ rỗng theo đúng thiết kế vì không đưa vào bản dump. Nếu bản sao lưu có từ trước T67 (chưa có bảng tạm) thì chạy thêm `npm run db:push` để tạo lại bảng. Ngoài ra, nếu nhà cung cấp hạ tầng có bật snapshot toàn bộ ổ đĩa VPS, bản snapshot đó vẫn chứa dữ liệu tạm đang nằm trên đĩa (ở dạng đã mã hóa bằng `TEMP_SOURCE_KEY`), nên cần áp dụng thời hạn tự xóa tương ứng cho snapshot VPS.

## 3. Tần suất sao lưu

- **Tự động mỗi đêm** (ngoài giờ khám, ví dụ qua `cron` hoặc `systemd timer`), theo định hướng trong `docs/02-ky-thuat/bao-mat-va-rui-ro.md`.
- **Thủ công bổ sung** ngay trước khi nâng cấp phiên bản lớn hoặc chạy `npm run db:push` có thay đổi cấu trúc bảng.
- **Xoay vòng xóa bản cũ**: tự động xóa các bản sao lưu quá hạn ở cả VPS lẫn nơi lưu ngoài máy, khớp tuyệt đối với thời hạn tự xóa được pháp lý duyệt.

## 4. Nơi lưu bản sao lưu

- **Bản tại chỗ trên VPS**: lưu ở thư mục riêng ngoài thư mục mã nguồn (`chmod 700`) để khôi phục nhanh khi thao tác nhầm.
- **Bản ngoài VPS**: sao chép tự động sang thiết bị/máy chủ khác (trong `docs/02-ky-thuat/bao-mat-va-rui-ro.md` dự kiến chép sang NAS công ty) qua kênh mã hóa (`rsync` hoặc `scp` bằng SSH key) để vẫn khôi phục được nếu VPS hỏng ổ cứng.
- Không lưu bản sao lưu trong thư mục web công khai hoặc kho Git.

## 5. Quy trình thử khôi phục định kỳ (mỗi tháng 1 lần)

Sao lưu mà chưa từng thử khôi phục thì chưa thể coi là an toàn. Theo `docs/02-ky-thuat/bao-mat-va-rui-ro.md`, **mỗi tháng thực hiện thử khôi phục 1 lần** vào một database tạm (không ảnh hưởng database đang chạy):

```bash
# Bước 1: Tạo một database tạm để thử khôi phục
docker compose exec -T postgres createdb -U postgres tro_ly_bac_si_test_restore

# Bước 2: Nạp tệp sao lưu gần nhất vào database tạm
docker compose exec -T postgres pg_restore -U postgres -d tro_ly_bac_si_test_restore < <thu-muc-sao-luu>/<ten-tep-sao-luu>.dump

# Bước 3: Kiểm tra danh sách bảng và số dòng cơ bản ở các bảng chính
docker compose exec -T postgres psql -U postgres -d tro_ly_bac_si_test_restore -c "\dt"
docker compose exec -T postgres psql -U postgres -d tro_ly_bac_si_test_restore -c "SELECT count(*) AS users FROM \"user\"; SELECT count(*) AS logs FROM admin_audit_log; SELECT count(*) AS notes FROM handwriting_note;"

# Bước 4: Xóa database tạm sau khi đã xác nhận khôi phục thành công
docker compose exec -T postgres dropdb -U postgres tro_ly_bac_si_test_restore
```

Sau mỗi lần thử, ghi lại ngày kiểm tra, tên tệp sao lưu đã thử, thời gian khôi phục và kết quả (Đạt / Lỗi + cách xử lý).

## 6. Cần quyết

- **Thời hạn tự xóa dữ liệu và bản sao lưu**: giữ bản sao lưu tối đa bao nhiêu ngày/tháng (áp dụng đồng thời trên VPS và bản ngoài VPS) trước khi dùng dữ liệu thật? Cần người phụ trách pháp lý duyệt bằng văn bản.
- **Nơi lưu bản sao lưu ngoài VPS**: chốt dùng NAS công ty tại phòng khám hay kho lưu trữ khác đặt tại Việt Nam?
- **Lịch chạy và cảnh báo lỗi**: chạy sao lưu lúc mấy giờ mỗi đêm và gửi cảnh báo cho ai khi `pg_dump` hoặc bước đồng bộ ra ngoài thất bại?
- **Mã hóa tệp sao lưu ngoài VPS**: có mã hóa tệp `.dump` (ví dụ bằng `age` hoặc `gpg`) trước khi chuyển khỏi VPS không, và ai giữ khóa giải mã dự phòng?
