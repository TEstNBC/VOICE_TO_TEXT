# Nghiệm thu T73 bước 1: connector MCP với MCP Inspector (29/12/2026)

Mục tiêu: kiểm connector `/api/mcp` (T70 OAuth, T71 công cụ, T72 skill) bằng client thật trước khi thử Claude thật (bước 2, cần HTTPS công khai).

## Môi trường thử
- Website `next start` cổng 3100 từ `main` 8e914a2, Postgres thử trong Docker (xoá sau khi thử), khoá bí mật giả đặt trên dòng lệnh, **không dùng `.env`**.
- Tài khoản `bacsi1@demo.local` (mật khẩu giả riêng cho lần thử). Client OAuth dev tạo bằng `scripts/tao-client-oauth-dev.mjs` (redirect `http://localhost:6274/oauth/callback`).
- MCP Inspector 2.21.0 (`npx`), người dùng bấm trên trình duyệt, có Claude trong Chrome hỗ trợ.
- Dữ liệu giả CA-001 nạp vào kho tạm qua `/api/nguon-tam`: lời thoại, ảnh ghi chú PNG, phiếu xét nghiệm PDF.

## Kết quả

| Kiểm | Kết quả |
|---|---|
| Khai báo OAuth (`/.well-known/oauth-protected-resource/api/mcp`, `oauth-authorization-server`) | Đạt: đúng `resource`, issuer, scope `hsba:doc`, `hsba:ghi-nhap`, PKCE S256 |
| Gọi `/api/mcp` không token | Đạt: 401 kèm `WWW-Authenticate` trỏ tới metadata |
| Đăng nhập OAuth bằng `bacsi1`, trang đồng ý, quay về Inspector | Đạt: Inspector "Connected" |
| Giao thức 2026-07-28 | Đạt: giữ `legacy: "reject"` |
| `tools/list` | Đạt: đủ 6 công cụ |
| `danh_sach_ca` | Đạt: CA-001, CA-002, CA-003 của bác sĩ, kèm trạng thái kho tạm |
| `lay_loi_thoai` | Đạt (lời thoại nhập qua website đúng dấu; bản nạp bằng curl trong Git Bash bị vỡ dấu là lỗi của cách nạp thử, không phải server) |
| `ghi_nhap_hsba` | Đạt: lưu nháp, hiện trên website; dòng chẩn đoán bị lọc; `CA-999` bị từ chối; nháp thiếu tiêu đề bị từ chối kèm danh sách mục thiếu |
| `subscriptions/listen` | Bị từ chối (-32603), đúng thiết kế `maxSubscriptions: 0`; không ảnh hưởng gọi công cụ |
| `lay_phieu_xet_nghiem` trả khối PDF | **Chưa có kết quả ghi nhận**, cần kiểm lại ở bước 2 với Claude thật |
| `lay_anh_ghi_chu` trả khối ảnh | **Chưa có kết quả ghi nhận**, kiểm lại ở bước 2 |

## Lỗi tìm thấy
- Mục 4(g): `Tăng huyết áp 5 năm` + `Đang dùng amlodipin` (không dấu chấm) bị bỏ cả hai dòng. Chữ "tăng" khớp `NEW_ORDER_PATTERN` (`lib/merge/pii-guard-patterns.js`). Giới hạn này đã ghi ở T105; người dùng đồng ý sửa ở **T112**.

## Bước 2 (chưa làm)
Thử với Claude thật trên claude.ai: cần địa chỉ HTTPS công khai (đề xuất Cloudflare Quick Tunnel, chỉ mở khi thử), kiểm thêm khối PDF và ảnh.
