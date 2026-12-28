# Connector Claude: route `/api/mcp` và 6 công cụ (T71)

Phần Claude gọi vào sau khi bác sĩ đã cấp quyền OAuth ở T70 (xem `2026-12-25-connector-oauth.md`). Chỉ dùng dữ liệu giả, chỉ mã ca, không tên bệnh nhân.

## 1. Đường đi một request

```text
Claude ──POST /api/mcp (Bearer JWT)──> requireMcpAuth (chữ ký JWKS, iss, aud = <BASE>/api/mcp, hạn, azp)
   └─> loadDoctorUser(claims.sub) đọc lại user trong DB ── không phải doctor → 403
   └─> createMcpHandler (legacy "reject", responseMode "json") ─> McpServer mới cho request này
         └─> tools/call ─> scopeChallenge (requireScopes) ─> runTool (lib/mcp/guard.js) ─> công cụ
   └─> mọi phản hồi gắn Cache-Control: no-store
```

- `app/api/mcp/route.js` chỉ xuất `POST`; GET/DELETE (phiên kiểu cũ) bị Next.js trả 405.
- **Issuer**: không truyền `issuer` cho `requireMcpAuth`; thư viện dùng `baseURL` trong context Better Auth (`<BASE>/api/auth`), trùng với `iss` mà `@better-auth/oauth-provider` ký vào token. **Resource**: truyền `getMcpResource(auth.options.baseURL)` = `<BASE>/api/mcp` (mặc định của thư viện là `<BASE>/api/auth`, sẽ sai `aud`).
- **Legacy**: giữ `legacy: "reject"`. Request kiểu 2025 (`initialize` không có `_meta` envelope) nhận lỗi `-32022 Unsupported protocol version` (HTTP 400). Nếu MCP Inspector hoặc Claude thật bị từ chối vì lý do này ở T73 thì đổi sang `"stateless"` trong `lib/mcp/server.js` (vẫn chỉ POST, bảo mật không đổi) và ghi lý do vào đây.
- Thân request tối đa 512 KB (`MCP_MAX_REQUEST_BYTES`): bản nháp 60.000 ký tự tiếng Việt (~180 KB UTF-8) cộng 2 danh sách 50×500 ký tự.
- SDK dùng logger câm và `onerror` rỗng; route không in gì ra console. Lỗi bất ngờ trả câu cố định, không kèm lỗi gốc.

## 2. Chốt chặn chung `runTool` (lib/mcp/guard.js)

Thứ tự kiểm, dừng ở lớp đầu tiên không đạt:

1. Vai `doctor` (user đọc lại từ DB, không tin vai trong token) → `not_doctor`.
2. Token có scope của công cụ → `forbidden`. (SDK cũng chặn trước bằng `requireScopes`, trả HTTP 403 `insufficient_scope`; lớp này là chốt thứ hai.)
3. Giới hạn 60 lần / 10 phút / bác sĩ (`lib/mcp/rate-limit.js`, RAM tiến trình, kiểu `create-rate-limit.js`) → `rate_limited`.
4. Mã ca khớp `^CA-\d{3,6}$` → `invalid`; rồi `getCaseForUser` (`canViewCase`). Ca của người khác → `forbidden`, ca không có → `not_found`; cả hai trả **cùng một câu** để không dò được mã ca.
5. Chạy công cụ. Công cụ trả `ok`, `missing` (thiếu nguồn, không phải lỗi), `invalid` hoặc `error`.
6. `finally`: ghi một dòng `mcp_call`.

Câu lỗi là hằng `MSG` trong `guard.js`, không bao giờ lặp lại đầu vào hay nội dung khám.

## 3. Bảng `mcp_call` (lib/db/schema-mcp.js)

| Cột | Ý nghĩa |
| --- | --- |
| `id` | `mcp_<uuid>` |
| `user_id` | mã tài khoản theo `sub` (không khoá ngoại, để vẫn ghi được khi tài khoản đã xoá) |
| `tool` | tên công cụ |
| `case_ref` | mã ca `CA-xxx` hoặc rỗng (chỉ ghi khi khớp mẫu) |
| `status` | `ok`, `missing`, `invalid`, `forbidden`, `not_found`, `not_doctor`, `rate_limited`, `error` |
| `duration_ms`, `created_at` | thời gian chạy, mốc ghi |

- Không lưu nội dung, ảnh, lời thoại, bản nháp, token, tham số. Giữ 30 ngày (`MCP_CALL_RETENTION_DAYS`, hằng riêng), dọn tối đa 1 lần/giờ trong `logMcpCall`.
- Cần chạy `npm run db:push` trên máy có DB để tạo bảng (chưa chạy trong T71).
- Request bị từ chối trước khi vào công cụ (401 token, 403 không phải doctor, 403 `insufficient_scope` của SDK) không có dòng `mcp_call`.

## 4. Sáu công cụ

| Công cụ | Scope | Đầu vào | Trả về |
| --- | --- | --- | --- |
| `danh_sach_ca` | `hsba:doc` | không | Mỗi ca của bác sĩ: số ảnh ghi chú, có phiếu XN/lời thoại chưa, hạn xoá sớm nhất, cờ bộ tệp chưa đủ |
| `lay_anh_ghi_chu` | `hsba:doc` | `ma_ca` | 1 câu mô tả + tối đa 5 khối `image` (base64) hoặc `resource` PDF |
| `lay_phieu_xet_nghiem` | `hsba:doc` | `ma_ca` | Như trên cho phiếu xét nghiệm |
| `lay_loi_thoai` | `hsba:doc` | `ma_ca` | Lời thoại (đã che PII khi lưu ở T68) bọc trong `<loi_thoai>`, mọi `<` `>` bên trong đã thoát |
| `lay_khung_hsba` | `hsba:doc` | `ma_ca` (không bắt buộc) | Danh sách mục (`DRAFT_BLOCK_TITLES`), quy tắc định dạng, khung `buildDraftSkeleton(caseRecord)` |
| `ghi_nhap_hsba` | `hsba:ghi-nhap` | `ma_ca`, `ban_nhap`, `cho_chua_chac[]`, `canh_bao[]` | `saveClaudeDraft` (T69); "Đã lưu bản nháp, chờ bác sĩ duyệt. Mở: /?ca=CA-001&tab=claude" + từng mục bị bỏ kèm số dòng |

- Annotations: 5 công cụ đọc `readOnlyHint: true`; `ghi_nhap_hsba` `readOnlyHint: false, destructiveHint: false, idempotentHint: true` (gọi lại thì ghi đè bản nháp cũ của ca).
- Mọi mô tả có câu "Không duyệt, không xoá hồ sơ." Không có công cụ duyệt, xoá, đổi trạng thái ca hay đọc ca người khác.
- Thiếu nguồn trả câu nhắn bình thường, ví dụ: "Ca CA-001 chưa có phiếu xét nghiệm trong kho tạm (hoặc đã quá 72 giờ)."
- Trần một lần trả ảnh/phiếu: 8 MB dữ liệu gốc (`MCP_MAX_RESULT_BYTES`); vượt thì gửi các tệp đầu và thêm câu "Còn N tệp chưa gửi do quá dung lượng".
- Không trả tên tệp (kho tạm không lưu tên tệp); `uri` của PDF chỉ là `hsba://<mã ca>/<loại>/<số thứ tự>`.
- `ghi_nhap_hsba` khi bản nháp sai khung trả câu 400 cố định của T69 (ví dụ "Bản nháp thiếu mục: ..."), tên mục lấy từ khung code. Dòng bị bỏ chỉ báo tên mục + số dòng, không lặp lại nội dung.

### Ghi chú lời thoại
Không dùng `escapeAngles` của `lib/agents/claude-client.js` vì hàm đó chuẩn hoá NFKC, biến `10⁹/L` thành `109/L`. `escapeTranscriptAngles` (lib/mcp/content-blocks.js) chỉ thay `<` `>` (và dạng fullwidth `＜＞`, small form `﹤﹥`) bằng `&lt;` `&gt;`.

### PDF
Trả khối `resource` (`mimeType: application/pdf`, `blob` base64). Nếu thử ở T73 thấy Claude không đọc được, phương án dự phòng: đổi PDF sang ảnh (cần thêm thư viện, phải hỏi) hoặc yêu cầu bác sĩ chụp ảnh phiếu thay vì PDF.

## 5. Tệp

- `app/api/mcp/route.js` — route POST, `requireMcpAuth`, đọc lại user, no-store.
- `lib/mcp/server.js` — `buildMcpServer`, `createMcpFetchHandler`, `callToolDirect` (deps tiêm: `tempStore`, `draftStore`, `logCall`, `checkRate`).
- `lib/mcp/guard.js`, `rate-limit.js`, `call-log.js`, `content-blocks.js`, `tools/*.js`.
- Test: `test/mcp-guard.test.js`, `test/mcp-tools-doc.test.js`, `test/mcp-tools.test.js` (gọi hàm trực tiếp, kho giả, không mạng).

## 6. Việc còn lại
- Trang `/` chưa đọc `?ca=...&tab=claude`; đường dẫn trả về hiện chỉ để bác sĩ biết ca nào (việc giao diện sau).
- Thử thật bằng MCP Inspector với token `bacsi1` (cần DB, `db:push`, `npm run dev`), kiểm `legacy: "reject"` và khối PDF ở T73.
