# Trợ lý bác sĩ — Phòng khám Việt Y (Giai đoạn 1)

Ứng dụng web hỗ trợ bác sĩ ghi âm hội thoại khám bệnh, đọc chữ viết tay, đọc phiếu xét nghiệm, gộp bản nháp có gắn nguồn từng dòng, duyệt 5 trạng thái và xuất hồ sơ Word (`.docx`) trên RAM. **Giai đoạn 1 (`15/12/2026 – 14/01/2027`) chỉ dùng dữ liệu giả và chưa lưu ca khám vào cơ sở dữ liệu.**

## 1. Công nghệ cốt lõi

- **Framework & Ngôn ngữ**: Next.js 16 (App Router, Turbopack), React 19, JavaScript thuần (không TypeScript).
- **Giao diện & Font**: Tailwind CSS v4 (khai báo token màu, font bằng `@theme` trong `app/globals.css`, không dùng `tailwind.config.js`), font `Be Vietnam Pro` qua `next/font/google` (`subsets: ["vietnamese", "latin"]`), tương thích màn hình từ `360px`.
- **Xác thực & CSDL**: PostgreSQL 16 + Drizzle ORM + Better Auth (lưu tài khoản, phiên đăng nhập & nhật ký khu quản trị).
- **Giọng nói & AI**: Soniox `stt-rt-v6` (khóa tạm cấp qua `/api/soniox-key`), hỗ trợ Claude / Gemini / FPT.AI cho OCR, Claude / Gemini cho đọc phiếu xét nghiệm và gộp hồ sơ.
- **Xuất tài liệu**: Thư viện `docx` tạo tệp `.docx` trực tiếp trên RAM, không ghi đĩa tạm.

## 2. Hướng dẫn cài đặt & chạy nhanh (5 bước)

### Bước 1: Cài đặt thư viện
```bash
npm install
```

### Bước 2: Tạo tệp cấu hình `.env`
Sao chép `.env.example` thành `.env`, sau đó điền tối thiểu 2 giá trị bắt buộc:
- `BETTER_AUTH_SECRET`: chuỗi ngẫu nhiên dài ít nhất **32 ký tự**.
- `DEMO_PASSWORD`: mật khẩu dùng chung cho 3 tài khoản mẫu (tối thiểu **8 ký tự**).
- Giữ `DEMO_MODE=true` để trải nghiệm trọn luồng mà không tốn phí API bên ngoài.

### Bước 3: Khởi động PostgreSQL & nạp tài khoản mẫu
Bật Docker Desktop, sau đó chạy lần lượt:
```bash
docker compose up -d   # chạy PostgreSQL 16 cục bộ trên 127.0.0.1:5432
npm run db:push        # tạo 10 bảng: 4 bảng Better Auth (user, session, account, verification) + admin_audit_log, handwriting_note, agent_run, agent_step, case_source_temp, hsba_draft
npm run db:seed        # tạo 3 tài khoản mẫu với mật khẩu từ DEMO_PASSWORD
```
Hai ngoại lệ lưu trữ so với "chưa lưu ca khám vào database": bảng `handwriting_note` (văn bản chữ viết tay bác sĩ chủ động lưu) và kho tạm mã hoá tối đa 72 giờ (`case_source_temp` cho nguồn ca khám, `hsba_draft` cho bản nháp HSBA từ Claude), xem `AGENTS.md`.

Ba tài khoản mẫu sau khi seed:
- `admin@demo.local` — Quản trị viên (truy cập `/admin`, **không** xem ca khám).
- `bacsi1@demo.local` — Bác sĩ Demo 1 (chỉ xem `CA-001`..`CA-003`).
- `bacsi2@demo.local` — Bác sĩ Demo 2 (chỉ xem `CA-004`..`CA-005`).

### Bước 4: Khởi chạy máy chủ phát triển
```bash
npm run dev
```
Mở `http://localhost:3000` trên trình duyệt.

> **Bắt buộc dùng cổng 3000**: `BETTER_AUTH_URL` trong `.env` là `http://localhost:3000` và Better Auth chỉ chấp nhận yêu cầu từ đúng địa chỉ này. Nếu cổng 3000 đang bận, Next.js tự nhảy sang cổng khác (ví dụ 3001) và nút **Đăng xuất** sẽ báo lỗi `Invalid origin` (403). Khi đó hãy tắt tiến trình đang giữ cổng 3000 (thường là một `next start` hoặc `npm run dev` chạy từ trước) rồi chạy lại `npm run dev`. Không sửa danh sách origin tin cậy chỉ để đổi cổng, vì đó là lớp chống CSRF.

> **Lưu ý khi phát triển**: Không chạy `npm run build` trong lúc đang mở trang bằng một tiến trình server cũ trên cùng thư mục vì `.next` bị tạo lại với mã hash CSS mới khiến giao diện mất CSS. Khi cần đổi qua lại, hãy nhấn `Ctrl + C` tắt server cũ, chạy lại `npm run dev` và tải lại cứng (`Ctrl + Shift + R`).

### Bước 5: Kiểm chứng tự động trước khi bàn giao
```bash
npm run lint
npm test
npm run build
```

## 3. Cấu trúc thư mục đóng gói

- `app/` — Các trang App Router (`/`, `/login`, `/admin`), `layout.js`, `globals.css` và các API route (`/api/auth/[...all]`, `/api/cases`, `/api/cases/[id]`, `/api/soniox-key`, `/api/doc-chu`, `/api/doc-phieu-xn`, `/api/loc-trieu-chung`, `/api/gop-ho-so`, `/api/ghi-chu-viet-tay`, `/api/mau-word`, `/api/xuat-word`, `/api/nguon-tam`, `/api/nhap-claude`, `/api/agent-runs`, `/api/admin/overview`, `/api/admin/users`, `/api/admin/agent-monitor`).
- `components/doctor/` — Bàn làm việc bác sĩ (danh sách ca, 4 khung nguồn, thanh duyệt 5 trạng thái, nút xuất Word).
- `components/admin/` — Khu quản trị `/admin` (thống kê, quản lý tài khoản, ma trận phân quyền, nhật ký).
- `components/ui/` & `components/auth/` — Thành phần giao diện dùng chung và nút đăng xuất.
- `hooks/` — Hook quản lý phiên làm việc bác sĩ, ghi âm Soniox WebSocket, OCR, phiếu xét nghiệm, gộp hồ sơ và xuất Word.
- `lib/` — Toàn bộ nghiệp vụ chạy server/thuần JS:
  - `permissions.js`, `cases.js`, `session.js`, `auth.js`, `db/` — Phân quyền fail-closed (`canViewCase`, `canAccessAdmin`), phiên đăng nhập và schema Drizzle.
  - `soniox/` — Cấp khóa tạm ngắn hạn & bộ ghép văn bản thời gian thực.
  - `ocr/` — Kiểm tra magic bytes ảnh & adapter Claude / Gemini / FPT.AI.
  - `labs/` — Kiểm tra ảnh/PDF, gọi AI đọc bảng & tự tính cờ (`classifyLabValue`) trên server.
  - `merge/` — Gộp 4 nguồn, che PII tồn dư và lọc câu tự chẩn đoán/kê đơn.
  - `review/` — Máy trạng thái 5 bước duyệt hồ sơ (`transitionCaseWorkflow`).
  - `word-export/` — Dựng tệp `.docx` trên RAM từ mẫu chuẩn hóa.
  - `admin/` — Dịch vụ quản trị tài khoản, lọc trắng DTO, bộ đệm vòng RAM kèm ghi bền nhật ký vào PostgreSQL.
- `scripts/` — Script `seed-demo.js` tạo tài khoản mẫu, `xoa-nguon-tam.mjs` dọn nguồn tạm quá hạn (`npm run temp:purge`), `agy-giao-viec.ps1`, `giao-viec-tu-chuyen.mjs` (+ `giao-viec-chuoi.mjs`) giao việc tự động, `thu-a4-that.mjs` thử agent A4 với Claude thật trên dữ liệu giả và `sync-ai-config.mjs` đồng bộ cấu hình đa AI (`npm run ai:sync`). Chi tiết xem `scripts/README.md`.
- `test/` — Bộ kiểm thử tự động `node --test` cho toàn bộ phân hệ.
- `docs/` — Tài liệu & prototype `.html` chia ngăn `01-tong-quan/` → `99-ghi-chu/` kèm bảng index 1 dòng/tệp tại `docs/README.md`.
- `assets/`, `data/` & `drizzle/` — Kho hình ảnh nội bộ, dữ liệu mẫu giả lập và đích xuất SQL migration.
- `.claude/`, `.agents/` & `.codex/` — Hai tệp luật gốc tại `.claude/rules/docs/` + hook chặn ghi lẻ ở gốc, tự động đồng bộ sang Antigravity và Codex.

## 4. Chuyển từ chế độ Demo sang gọi AI thật (`DEMO_MODE=false`)

1. Đặt `DEMO_MODE=false` trong tệp `.env` ở server (không đưa khóa lên trình duyệt).
2. **Ghi âm Soniox**: điền `SONIOX_API_KEY`. Trình duyệt sẽ tự xin khóa tạm ngắn hạn qua `POST /api/soniox-key`.
3. **Đọc chữ viết tay (OCR)**: chọn `OCR_PROVIDER` là `claude`, `gemini` hoặc `fpt`, rồi điền khóa tương ứng (`ANTHROPIC_API_KEY`, `GEMINI_API_KEY` hoặc `FPT_AI_API_KEY`). Có thể tùy chỉnh `ANTHROPIC_OCR_MODEL`, `GEMINI_OCR_MODEL`, `FPT_AI_OCR_URL`.
4. **Đọc phiếu xét nghiệm & Gộp hồ sơ**: cấu hình `LAB_PROVIDER` và `MERGE_PROVIDER` (`claude` hoặc `gemini`; nếu để trống sẽ tự lấy theo `OCR_PROVIDER`, riêng `fpt` tự chuyển sang `claude`). Tùy chọn model gộp: `ANTHROPIC_MERGE_MODEL`, `GEMINI_MERGE_MODEL`.
5. **Bật gọi AI qua API**: các route AI (`/api/doc-chu`, `/api/doc-phieu-xn`, `/api/loc-trieu-chung`, `/api/gop-ho-so`, `/api/agent-runs`) mặc định tắt và trả `403`. Chỉ chạy khi `AI_API_ENABLED=true` hoặc `DEMO_MODE=true` (Demo không gọi mạng); ngoại lệ: `/api/agent-runs` còn chạy được ở chế độ giả cục bộ khi `AGENT_CHAIN_MOCK=true`.
6. **Chuỗi agent thử nghiệm**: `AGENT_CHAIN_ENABLED=true` để bật `/api/agent-runs` (mặc định tắt); `AGENT_CHAIN_MOCK=true` chạy bộ giả cục bộ, chỉ dùng trên máy dev, tự bị bỏ qua khi `NODE_ENV=production`.
7. **Kho lưu tạm 72 giờ** (`case_source_temp`, `hsba_draft`): chạy `npm run db:push` để tạo đủ bảng; `TEMP_SOURCE_KEY` là khóa mã hoá AES-256-GCM (32 byte base64); `TEMP_SOURCE_TTL_MINUTES` ghi đè thời hạn lưu theo phút (1..4320) để thử hết hạn nhanh, chỉ có tác dụng ngoài production (production luôn 72 giờ).
8. Khởi động lại server sau khi đổi `.env`.

## 5. Phân định minh bạch: Chạy thật vs Mô phỏng / Giới hạn Giai đoạn 1

| Hạng mục | Phần CHẠY THẬT | Phần MÔ PHỎNG / GIỚI HẠN GĐ1 |
| --- | --- | --- |
| 1. Đăng nhập & Phân quyền | Better Auth + PostgreSQL thật, `proxy.js`, kiểm quyền `canViewCase` & `canAccessAdmin` trên server. | Dùng 3 tài khoản seed mẫu (`DEMO_PASSWORD`); chưa có luồng quên mật khẩu/email thật. |
| 2. Bàn làm việc bác sĩ | Giao diện đầy đủ 4 nguồn, responsive từ `360px`, lọc đúng ca theo bác sĩ đang đăng nhập. | Danh sách 5 ca `CA-001`..`CA-005` là dữ liệu giả trong `lib/sample-cases.js`, chưa lưu ca vào PostgreSQL. |
| 3. Ghi âm Soniox | Xin khóa tạm qua `/api/soniox-key`, kết nối WebSocket `stt-rt-v6`, tách người nói, ghép token thời gian thực khi `DEMO_MODE=false`. | Khi `DEMO_MODE=true`, mô phỏng lời thoại mẫu không gọi mạng và không mở khóa thật. |
| 4. Đọc chữ viết tay (OCR) | Xác thực magic bytes ảnh JPG/PNG/WebP (<= 5MB), bắt buộc tick che họ tên & SĐT, gọi Claude/Gemini/FPT.AI khi `DEMO_MODE=false`. | Khi `DEMO_MODE=true`, trả văn bản mẫu của ca sau khi vẫn kiểm tra đủ magic bytes và xác nhận che PII. |
| 5. Phiếu xét nghiệm | Xác thực magic bytes ảnh/PDF (<= 5MB), trích xuất qua Claude/Gemini và **luôn tự tính cờ** bằng `classifyLabValue` trên server. | Khi `DEMO_MODE=true`, dùng bảng chỉ số mẫu nhưng vẫn tự tính lại toàn bộ cờ trên server. |
| 6. Gộp hồ sơ 4 nguồn | Gọi Claude/Gemini, hậu kiểm bắt buộc nhãn `[Nguồn: ...]`, che PII tồn dư và chặn AI tự chẩn đoán/kê đơn. | Khi `DEMO_MODE=true`, ghép theo câu mẫu có gắn nguồn và che PII mà không gọi AI ngoài. |
| 7. Duyệt 5 trạng thái & Xuất Word | Máy trạng thái 5 bước khóa sửa khi chờ duyệt/đã ký; tạo tệp `.docx` thật trên RAM bằng thư viện `docx`, người ký lấy từ phiên server. | Trạng thái duyệt giữ trong bộ nhớ phiên trình duyệt (tải lại trang sẽ đặt lại do GĐ1 chưa lưu ca vào DB). |
| 8. Khu Quản trị (`/admin`) | Đọc/tạo tài khoản, đổi vai trò, thu hồi phiên và lưu bền nhật ký quản trị & cảnh báo `403` vào bảng `admin_audit_log` trên PostgreSQL (kèm fallback bộ đệm RAM 50 dòng khi mất kết nối DB). | Ma trận quyền khóa chỉ đọc theo quy tắc bảo mật GĐ1; hạn giữ nhật ký mặc định 90 ngày (`AUDIT_RETENTION_DAYS = 90`). |

## 6. Nguyên tắc bảo mật & Lưu ý trước Giai đoạn 2

- **Chỉ dùng mã ca giả**: Tuyệt đối không nhập tên thật, SĐT thật, CCCD thật hay dữ liệu bệnh nhân thật trong Giai đoạn 1.
- **Không lưu tệp & không log nội dung khám**: Không lưu âm thanh, ảnh chụp, PDF hay tệp Word tạm ra ổ cứng (trừ bản mã hoá tối đa 72 giờ trong bảng `case_source_temp` khi bác sĩ bấm "Lưu tạm cho Claude"); không dùng `console.log`/`localStorage` cho dữ liệu khám; toàn bộ API nghiệp vụ gắn `Cache-Control: no-store`.
- **Chốt chặn che PII & không tự chẩn đoán**: Bắt buộc bác sĩ xác nhận đã che họ tên & SĐT trước khi gửi ảnh/PDF; AI chỉ tóm tắt gắn nguồn, không tự chẩn đoán hay kê thuốc.
- **Khóa cứng hạ tầng**: Cổng PostgreSQL trong `docker-compose.yml` chỉ lắng nghe `127.0.0.1:5432`; khóa API chỉ ở server `.env`.
- **Điều kiện trước Giai đoạn 2**: Cần người phụ trách pháp lý của phòng khám duyệt phiếu đồng ý xử lý dữ liệu sức khỏe và hồ sơ đánh giá tác động chuyển dữ liệu ra nước ngoài (theo Luật BVDLCN 91/2025/QH15 & Nghị định 356/2025/NĐ-CP) trước khi bật lưu DB và dùng trên dữ liệu bệnh nhân thật. Xem thêm `docs/02-ky-thuat/bao-mat-va-rui-ro.md`.
