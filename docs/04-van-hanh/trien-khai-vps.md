# Sổ tay triển khai VPS (Việt Nam)

Tài liệu này hướng dẫn cài đặt và chạy ứng dụng **Trợ lý bác sĩ** trên VPS đặt tại Việt Nam cho người mới vận hành. Mọi lệnh đều dùng chỗ giữ chỗ như `<ten-mien>`, `<duong-dan-du-an>` — thay bằng giá trị thật của phòng khám khi thực hiện.

## 1. Điều kiện máy chủ

- **VPS đặt tại Việt Nam** (theo `AGENTS.md`; tham khảo cấu hình 2 vCPU, 4 GB RAM trong `docs/02-ky-thuat/bao-mat-va-rui-ro.md`).
- **Phần mềm cần cài sẵn**:
  - Node.js bản `>= 20.3` (theo `package.json`) và `npm`.
  - `git`, Docker và Docker Compose (chạy PostgreSQL `postgres:16-alpine` theo `docker-compose.yml`).
- **Bảo mật máy chủ cơ bản**:
  - Đăng nhập SSH bằng khóa (SSH key), tắt đăng nhập bằng mật khẩu.
  - Bật tường lửa (ví dụ `ufw`), chỉ mở cổng SSH, `80` (HTTP) và `443` (HTTPS); **không mở** cổng `3000` (Next.js) và `5432` (PostgreSQL) ra internet.
  - Cập nhật bản vá bảo mật hệ điều hành định kỳ.

## 2. Bảng biến môi trường (từ `.env.example`)

Tạo tệp `.env` trực tiếp trên VPS từ mẫu `.env.example`, phân quyền chỉ tài khoản chạy ứng dụng đọc được (`chmod 600 .env`) và **tuyệt đối không đưa `.env` lên Git**.

| Tên biến | Ý nghĩa |
| --- | --- |
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL cục bộ (khớp mật khẩu của container DB). |
| `BETTER_AUTH_SECRET` | Chuỗi bí mật ký phiên Better Auth, tối thiểu 32 ký tự ngẫu nhiên. |
| `BETTER_AUTH_URL` | Địa chỉ HTTPS chính thức của ứng dụng, ví dụ `https://<ten-mien>`. |
| `DEMO_PASSWORD` | Mật khẩu tài khoản mẫu cho `npm run db:seed` (tối thiểu 8 ký tự). Chỉ dùng ở môi trường thử. |
| `SONIOX_API_KEY` | Khóa API Soniox chỉ dùng ở server để cấp khóa tạm qua `/api/soniox-key`. |
| `AI_API_ENABLED` | `true` = cho phép các route AI (đọc chữ, đọc phiếu, lọc triệu chứng, gộp, chuỗi agent) gọi API ngoài khi `DEMO_MODE=false`; mặc định `false` (các route trả `403`). |
| `OCR_PROVIDER` | Dịch vụ đọc chữ viết tay mặc định: `claude`, `gemini`, `fpt`, `fpt-llm` hoặc `openai-compatible` (hai nhà sau chỉ đọc ảnh, chưa đọc PDF). |
| `LAB_PROVIDER` | Dịch vụ đọc phiếu xét nghiệm: `claude`, `gemini`, `fpt-llm` hoặc `openai-compatible` (bỏ trống lấy theo `OCR_PROVIDER`; nếu là `fpt` tự dùng `claude`). |
| `MERGE_PROVIDER` | Dịch vụ gộp hồ sơ: `claude`, `gemini` hoặc `openai-compatible` (bỏ trống lấy theo `OCR_PROVIDER`; nếu là `fpt` hoặc `fpt-llm` tự dùng `claude`). |
| `ANTHROPIC_API_KEY` | Khóa API Anthropic (Claude), chỉ lưu ở server. |
| `GEMINI_API_KEY` | Khóa API Google Gemini (chỉ dùng gói trả phí nếu có dữ liệu thật). |
| `FPT_AI_API_KEY` | Khóa API FPT.AI Reader (khi `OCR_PROVIDER=fpt`). |
| `FPT_OCR_ENABLED` | `true` = chỉ mở mục 2/3 khi mục đó dùng `fpt-llm`, các phần AI khác vẫn tắt theo `AI_API_ENABLED`. |
| `FPT_LLM_API_KEY` | Khóa API FPT AI (token-api), dùng khi `OCR_PROVIDER` hoặc `LAB_PROVIDER` là `fpt-llm`. |
| `FPT_LLM_MODEL` | Model đọc ảnh của FPT AI (bỏ trống dùng `Qwen4-35B-A3B`). |
| `FPT_LLM_URL` | Địa chỉ API FPT AI, bắt buộc https và là máy chủ FPT (`*.fpt.ai`, `*.fptcloud.com`) (bỏ trống dùng `https://token-api.fpt.ai/v1`). |
| `DRAFT_PROVIDERS` | Nhà cung cấp soạn nháp HSBA thử (nút "Soạn nháp bằng ... (thử)", API `/api/nhap-ai`), cách nhau dấu phẩy: `fpt-llm`, `openai-compatible`, `gemini`, `claude`. Để trống = tắt hết, tên lạ bị bỏ; chỉ nhà được liệt kê mới gọi được. Thiếu khóa/cấu hình thì nhà đó không hiện ở giao diện. `claude` mặc định tắt (không dùng API trả phí). Chỉ dữ liệu giả cho tới khi người phụ trách pháp lý duyệt. |
| `FPT_DRAFT_ENABLED` | Cũ, nên dùng `DRAFT_PROVIDERS`: `true` = bật thêm `fpt-llm` (dùng `FPT_LLM_*`). `/api/nhap-fpt` giữ lại, tương đương `provider: fpt-llm`. |
| `DRAFT_OPENAI_COMPAT_URL` | Địa chỉ đầy đủ tới `.../chat/completions` của máy chủ tương thích OpenAI. Bắt buộc `https`; `http` chỉ cho `localhost`, `127.0.0.1`, `[::1]`; cấm tài khoản/mật khẩu, `#`, `?`. |
| `DRAFT_OPENAI_COMPAT_API_KEY` | Khóa của máy chủ trên (tùy chọn; trống thì không gửi header Authorization, dành cho mô hình chạy cục bộ). |
| `DRAFT_OPENAI_COMPAT_MODEL` | Tên model (bắt buộc, chỉ chữ, số và `. _ : / -`). |
| `DRAFT_OPENAI_COMPAT_LABEL` | Tên hiển thị trên nút (tùy chọn, tối đa 30 ký tự; chữ, số, dấu cách, `. _ - ( )`). |
| `GEMINI_DRAFT_MODEL` | Model Gemini soạn nháp (dùng `GEMINI_API_KEY`); trống dùng model mặc định của đọc chữ. |
| `ANTHROPIC_DRAFT_MODEL` | Model Claude soạn nháp (dùng `ANTHROPIC_API_KEY`, chỉ khi `claude` có trong `DRAFT_PROVIDERS`); trống dùng model mặc định. |
| `OPENAI_COMPAT_URL`, `OPENAI_COMPAT_API_KEY`, `OPENAI_COMPAT_MODEL` | Máy chủ AI bất kỳ chuẩn OpenAI cho đọc chữ, đọc phiếu, gộp hồ sơ, lọc triệu chứng (`openai-compatible`): địa chỉ đầy đủ `.../chat/completions` (https; http chỉ loopback), khóa tùy chọn, model; model riêng từng việc: `OCR_`/`LAB_`/`MERGE_OPENAI_COMPAT_MODEL`. Vẫn sau `AI_API_ENABLED`; chỉ dữ liệu giả. |
| `ANTHROPIC_OCR_MODEL` | Tên model Claude cho đọc chữ viết tay (bỏ trống dùng mặc định). |
| `GEMINI_OCR_MODEL` | Tên model Gemini cho đọc chữ viết tay (bỏ trống dùng mặc định). |
| `ANTHROPIC_MERGE_MODEL` | Tên model Claude cho gộp hồ sơ (bỏ trống dùng mặc định). |
| `GEMINI_MERGE_MODEL` | Tên model Gemini cho gộp hồ sơ (bỏ trống dùng mặc định). |
| `FPT_AI_OCR_URL` | Địa chỉ API FPT.AI Reader (bỏ trống dùng mặc định). |
| `DEMO_MODE` | `true` = dùng dữ liệu giả, không gọi API ngoài; `false` = gọi API thật. |
| `AGENT_CHAIN_ENABLED` | Bật/tắt chuỗi agent thử nghiệm `/api/agent-runs` (mặc định `false`). |
| `AGENT_CHAIN_MOCK` | Bộ giả lập chuỗi agent cho máy dev; tự bị bỏ qua khi `NODE_ENV=production`, không bật trên VPS. |
| `TEMP_SOURCE_KEY` | Khóa mã hóa AES-256-GCM (32 byte base64) cho hai bảng kho lưu tạm `case_source_temp` và `hsba_draft`. |
| `TEMP_SOURCE_TTL_MINUTES` | Ghi đè thời hạn lưu tạm theo phút (1–4320); tự bị bỏ qua khi `NODE_ENV=production`. |

> Lưu ý: `docker-compose.yml` còn đọc biến `POSTGRES_PASSWORD` để đặt mật khẩu container PostgreSQL. Trên VPS phải đặt mật khẩu mạnh trong `.env` (không giữ mật khẩu mẫu cục bộ) và khai báo khớp trong `DATABASE_URL`. Đặt mật khẩu TRƯỚC lần `docker compose up -d` đầu tiên: nếu volume `pgdata` đã tạo bằng mật khẩu mẫu thì đổi biến sau đó không đổi được mật khẩu thật (phải chạy `ALTER USER postgres PASSWORD '...'`).

## 3. PostgreSQL chỉ lắng nghe `127.0.0.1`

Trong `docker-compose.yml`, dịch vụ `postgres` (`postgres:16-alpine`, database `tro_ly_bac_si`, volume `pgdata`) đã gắn cổng `"127.0.0.1:5432:5432"`. Nhờ vậy PostgreSQL chỉ nhận kết nối từ chính VPS, không lộ ra internet. Khi chỉnh sửa `docker-compose.yml`, giữ nguyên `127.0.0.1:5432:5432` và không mở cổng `5432` trên tường lửa.

## 4. Các bước triển khai

```bash
# Chuyển vào thư mục chứa mã nguồn trên VPS và kéo bản mới nhất từ nhánh chính
cd <duong-dan-du-an>
git pull origin main
# Tạo tệp .env từ mẫu (chỉ làm lần đầu, sau đó điền giá trị thật) và giới hạn quyền đọc
cp .env.example .env
chmod 600 .env
# Khởi động PostgreSQL chạy nền bằng Docker Compose
docker compose up -d
# Cài đúng phiên bản thư viện theo package-lock.json và đẩy cấu trúc bảng (gồm case_source_temp và hsba_draft) lên PostgreSQL
npm ci
npm run db:push
# CHỈ môi trường thử/demo mới bỏ dấu # để tạo tài khoản mẫu (KHÔNG chạy trên môi trường vận hành thật)
# npm run db:seed
# Biên dịch và chạy thử server Next.js ở chế độ production, chỉ nghe nội bộ 127.0.0.1:3000 (nginx sẽ chuyển tiếp vào)
npm run build
npm start -- -H 127.0.0.1 -p 3000
```

## 5. Reverse proxy HTTPS và lý do bắt buộc HTTPS

### Vì sao bắt buộc dùng HTTPS
- **Micro chỉ mở được trên HTTPS**: trình duyệt (nhất là trên điện thoại) chặn `navigator.mediaDevices.getUserMedia` nếu trang chạy qua HTTP thường (chỉ `localhost` được miễn khi phát triển) — xem `lib/soniox/live-client.js` và `lib/soniox/live-client-helpers.js`.
- **Bảo vệ phiên đăng nhập và dữ liệu truyền tải**: mã hóa cookie phiên Better Auth (`proxy.js`) và yêu cầu API giữa trình duyệt với máy chủ.

### Đặt Next.js sau reverse proxy (gợi ý: nginx + Let's Encrypt)
Next.js chạy cục bộ tại `http://127.0.0.1:3000`, phía trước đặt một reverse proxy (ví dụ **nginx** — đây là gợi ý, có thể dùng Caddy hoặc proxy tương đương) nhận kết nối HTTPS ở cổng `443`, tự chuyển hướng cổng `80` sang `443`, và cấp/gia hạn chứng chỉ SSL miễn phí bằng Let's Encrypt (`certbot`).

```nginx
# Cổng 80: chuyển sang HTTPS (cổng 80 cũng cần mở để Let's Encrypt cấp/gia hạn chứng chỉ)
server {
    listen 80;
    server_name <ten-mien>;
    return 301 https://$host$request_uri;
}

# Gợi ý cấu hình khối server nginx cho <ten-mien> (sau khi cài chứng chỉ SSL)
server {
    listen 443 ssl;
    http2 on;  # nginx >= 1.25.1; bản cũ hơn dùng `listen 443 ssl http2;`
    server_name <ten-mien>;

    # Đường dẫn chứng chỉ Let's Encrypt
    ssl_certificate /etc/letsencrypt/live/<ten-mien>/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/<ten-mien>/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

```bash
# Kiểm tra cú pháp cấu hình nginx trước khi nạp lại
sudo nginx -t

# Nạp lại cấu hình nginx mà không ngắt kết nối đang chạy
sudo systemctl reload nginx
```

## 6. Tiến trình chạy nền (gợi ý: systemd)

Không để `npm start` chạy trong cửa sổ terminal mở tay. Gợi ý tạo dịch vụ **systemd** (hoặc trình quản lý tương đương như `pm2`) để ứng dụng tự khởi động lại khi gặp lỗi hoặc khi VPS khởi động lại:

```ini
# Tệp gợi ý: /etc/systemd/system/tro-ly-bac-si.service
[Unit]
Description=Tro ly bac si (Next.js)
After=network.target docker.service

[Service]
Type=simple
User=<tai-khoan-chay-app>
WorkingDirectory=<duong-dan-du-an>
Environment=NODE_ENV=production
# next start chỉ đọc cờ -H/-p (không đọc biến HOSTNAME): ép nghe 127.0.0.1 để chỉ nginx gọi được
# Đường dẫn npm có thể khác nếu cài Node bằng nvm/nodesource: kiểm tra bằng `which npm`
ExecStart=/usr/bin/npm start -- -H 127.0.0.1 -p 3000
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
# Nạp lại danh sách dịch vụ systemd sau khi tạo/sửa tệp .service
sudo systemctl daemon-reload

# Bật tự khởi động cùng VPS và khởi chạy dịch vụ ngay
sudo systemctl enable --now tro-ly-bac-si

# Xem trạng thái dịch vụ và nhật ký lỗi gần nhất (ứng dụng không log nội dung khám)
sudo systemctl status tro-ly-bac-si
sudo journalctl -u tro-ly-bac-si -n 50 --no-pager
```

### Dọn nguồn ca khám lưu tạm mỗi giờ (cron)
Đặt cron bằng tài khoản chạy app (`crontab -e`); kiểm đường dẫn `npm` trước bằng `which npm`:
```cron
7 * * * * { cd <duong-dan-du-an> && timeout 120 /usr/bin/npm run --silent temp:purge || echo "LOI temp:purge ma $?"; } 2>&1 | logger -t tro-ly-bac-si-temp
```
Đúng 72 giờ kể từ lần lưu là không đọc được nữa; dòng mã hóa bị xóa hẳn ở lần đọc hoặc lần cron kế tiếp, trễ tối đa khoảng 1 giờ. Kiểm bằng `sudo journalctl -t tro-ly-bac-si-temp -n 5`: mỗi giờ phải có 1 dòng "Đã xoá ..."; thấy `LOI` hoặc không có dòng mới là lịch dọn đang hỏng.

## 7. Kiểm tra sau triển khai

1. **Chặn trang khi chưa đăng nhập**: mở `https://<ten-mien>` bằng cửa sổ ẩn danh → phải tự chuyển về `/login` (do `proxy.js` kiểm tra cookie phiên).
2. **Bảo vệ `/api/soniox-key`**: gọi `POST https://<ten-mien>/api/soniox-key` khi chưa đăng nhập → phải trả lỗi `401` (không cấp khóa tạm).
3. **Đăng nhập và ghi âm**: đăng nhập bằng tài khoản bác sĩ → vào được bàn làm việc, xin khóa tạm thành công và trình duyệt hỏi quyền micro trên HTTPS.
4. **Phân quyền khu quản trị**: dùng tài khoản vai trò `doctor` mở `https://<ten-mien>/admin` → phải bị chặn; chỉ tài khoản `admin` mới truy cập được.

## 8. Quay lui (rollback) khi gặp lỗi

```bash
# Xem danh sách các commit gần nhất để chọn mốc ổn định trước đó
git log --oneline -5

# Quay mã nguồn về commit ổn định (HEAD sẽ ở trạng thái detached; xong việc thì `git checkout main`)
git checkout <ma-commit-on-dinh>

# Cài lại đúng thư viện, biên dịch lại và khởi động lại dịch vụ
npm ci
npm run build
sudo systemctl restart tro-ly-bac-si
```

Nếu quay về bản chưa có kho lưu tạm (trước T67): gỡ dòng cron `temp:purge` và xóa bảng tạm (lệnh `DROP TABLE` ở hướng dẫn khôi phục).

Nếu bản triển khai mới có thay đổi cấu trúc database làm lỗi dữ liệu, dừng dịch vụ `tro-ly-bac-si` và khôi phục bản sao lưu PostgreSQL theo hướng dẫn tại `docs/04-van-hanh/sao-luu-va-khoi-phuc.md`.

## 9. Cần quyết

- **Nhà cung cấp VPS chính thức**: chọn BizFly, Viettel IDC hay nhà cung cấp khác tại Việt Nam?
- **Tên miền chính thức (`<ten-mien>`)**: phòng khám dùng tên miền nào và ai quản lý bản ghi DNS?
- **Reverse proxy & trình chạy nền**: chốt dùng `nginx` + `systemd` hay chọn `Caddy` / `pm2`?
- **Giám sát sự cố**: cài Uptime Kuma ở đâu và gửi cảnh báo cho ai khi web ngừng hoạt động?
