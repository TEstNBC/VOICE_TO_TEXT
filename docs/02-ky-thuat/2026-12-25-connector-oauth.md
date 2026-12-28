# Connector Claude: máy chủ OAuth (T70)

Tài liệu mô tả cách ứng dụng Trợ lý bác sĩ đóng vai **OAuth 2.1 authorization server** để Claude (connector MCP) được bác sĩ cấp quyền đọc nguồn ca khám lưu tạm và ghi bản nháp HSBA của chính bác sĩ đó. Phần MCP server (`/api/mcp`, các tool) làm ở T71.

- Thư viện: Better Auth + plugin `mcp` (dựa trên `@better-auth/oauth-provider`), `jwt`, `cimd`. Cấu hình ở `lib/auth.js`, hằng số ở `lib/oauth/config.js`.
- Chỉ dùng dữ liệu giả, dùng mã ca, không tên bệnh nhân. Bảng OAuth không chứa dữ liệu ca khám.
- Không ghi token, scope, `client_id`, query vào log hay nhật ký.

## 1. Luồng cấp quyền

1. Bác sĩ thêm connector trong Claude, nhập địa chỉ `<BASE>/api/mcp`.
2. Claude đọc metadata:
   - `/.well-known/oauth-protected-resource/api/mcp` → `resource` = `<BASE>/api/mcp`, danh sách scope.
   - `/.well-known/oauth-authorization-server/api/auth` → `issuer`, `authorization_endpoint`, `token_endpoint`. Không có `registration_endpoint` (không cho tự đăng ký client).
   - `proxy.js` cho qua `/.well-known/*` khi chưa đăng nhập.
3. Claude dùng **CIMD** (Client ID Metadata Document): `client_id` là một URL `https://claude.ai/...`. Chỉ origin trong `CIMD_ALLOWED_ORIGINS` được nhận.
4. Trình duyệt mở `GET /api/auth/oauth2/authorize?...` (PKCE bắt buộc). Máy chủ ký query (`sig`, `exp`) rồi chuyển:
   - Chưa đăng nhập → `/login?<query đã ký>`. Trang login gửi kèm `oauth_query`, đăng nhập xong máy chủ trả `{ redirect: true, url }`, login chỉ chuyển theo `url` tương đối hoặc `https:` (`lib/oauth/login-redirect.js`).
   - Đã đăng nhập → `/oauth/dong-y?<query đã ký>`.
5. Trang `/oauth/dong-y` (`app/oauth/dong-y/page.js`):
   - Kiểm chữ ký bằng `verifyOAuthQueryParams(query, secret)`. Sai/hết hạn → "Liên kết đã hết hạn, hãy bấm Connect lại trong Claude".
   - Đọc phiên, chạy `decideConnectorConsent(user)`: chỉ vai `doctor` được cấp quyền.
   - Hiện tên client (`client_name`, **do ứng dụng tự khai**, không đáng tin tuyệt đối) và host của `client_id`.
6. Form `components/oauth/consent-form.js` gửi `POST /api/auth/oauth2/consent` `{ accept, oauth_query }`, nhận `{ redirect: true, url }` rồi chuyển về Claude kèm `code` (hoặc `error=access_denied`).
   - Không phải bác sĩ: form tự gửi `accept:false` đúng 1 lần.
   - Chốt chặn server: `lib/oauth/consent-guard.js` ép `accept:false` cho mọi tài khoản không phải bác sĩ và ghi nhật ký admin nhóm `mcp` ("Connector Claude"), kể cả khi ai đó gọi API trực tiếp.
7. Claude đổi `code` lấy token tại `POST /api/auth/oauth2/token`:
   - Access token: JWT, sống 15 phút (`ACCESS_TOKEN_SECONDS = 900`), `aud` = `<BASE>/api/mcp`.
   - Refresh token: 30 ngày (`REFRESH_TOKEN_SECONDS`), xoay vòng mỗi lần dùng, `refreshTokenReuseInterval: 0` nên dùng lại refresh cũ bị từ chối.

```text
Claude ──metadata──> /.well-known/...
Claude ──authorize─> /api/auth/oauth2/authorize ──> /login ──> /oauth/dong-y
/oauth/dong-y ──Cho phép──> /api/auth/oauth2/consent ──> Claude (?code=...)
Claude ──code + PKCE──> /api/auth/oauth2/token ──> access + refresh token
```

## 2. Ba scope

| Scope | Ý nghĩa |
| --- | --- |
| `hsba:doc` | Đọc nguồn ca khám đã lưu tạm (`case_source_temp`) của chính bác sĩ. |
| `hsba:ghi-nhap` | Ghi bản nháp HSBA (`hsba_draft`) chờ bác sĩ duyệt, chỉ cho ca của chính bác sĩ. |
| `offline_access` | Cấp refresh token để Claude giữ kết nối, tối đa 30 ngày. |

Nhãn tiếng Việt hiển thị cho bác sĩ lấy từ `SCOPE_LABELS`. Trang đồng ý chỉ hiện scope nằm trong `MCP_SCOPES`.

## 3. Thu hồi quyền

- Admin **thu hồi phiên** hoặc **đổi vai** một tài khoản (`lib/admin/admin-queries.js`): xoá luôn `oauth_refresh_token`, `oauth_access_token`, `oauth_consent` của người đó. Refresh token cũ bị từ chối, Claude phải kết nối lại.
- Giới hạn: access token là JWT ký sẵn, **vẫn còn hiệu lực tới khi hết hạn (tối đa 15 phút)** dù đã xoá trong DB.
- Vì vậy **T71 bắt buộc**: ở mỗi request vào `/api/mcp`, sau khi kiểm chữ ký JWT phải đọc lại user theo `sub` và kiểm vai `doctor` (và quyền "bác sĩ chỉ xem ca của mình" qua hàm dùng chung). Không tin vai ghi trong token.
- Bác sĩ có thể gỡ connector ở phía Claude; refresh token còn trong DB sẽ tự hết hạn sau 30 ngày.

## 4. Thử local với MCP Inspector

Chỉ dùng tài khoản và dữ liệu giả.

1. Chạy Postgres local và `npm run dev` (cổng 3000). Ở máy dev, thiếu `BETTER_AUTH_URL` thì dùng `http://localhost:3000`.
2. Tạo client dev (không chạy được khi `NODE_ENV=production`):

   ```bash
   npm run oauth:dev-client
   ```

   Lệnh chỉ in `client_id` của client "MCP Inspector (dev)" (public client, `token_endpoint_auth_method: none`, redirect `http://localhost:6274/oauth/callback` và `/oauth/callback/debug`).
3. Mở MCP Inspector (`npx @modelcontextprotocol/inspector`, giao diện ở cổng 6274), chọn transport Streamable HTTP, URL `http://localhost:3000/api/mcp`, mục OAuth điền `client_id` vừa in, scope `hsba:doc hsba:ghi-nhap offline_access`.
4. Bấm Connect → đăng nhập tài khoản bác sĩ giả → trang đồng ý → "Cho phép" → Inspector nhận `code` và đổi lấy token.
5. Thử thêm: đăng nhập admin phải bị trả `access_denied` và `/admin` có dòng "Connector Claude"; bác sĩ bấm "Từ chối" cũng nhận `access_denied`.
6. Gọi công cụ (T71): `/api/mcp` chỉ nhận giao thức 2026-07-28 (`legacy: "reject"`), client phải gửi header `Mcp-Method`/`Mcp-Name`. Inspector chưa hỗ trợ 2026-07-28 thì đổi `legacy` sang `"stateless"` hoặc dùng `scripts/thu-mcp.mjs`; xem `connector-mcp-cong-cu.md`.

Ghi chú: chỉ khi chính trang web đang chạy trên `localhost`, trang login/đồng ý mới cho chuyển về `http://localhost` hoặc `http://127.0.0.1`; mọi địa chỉ `http:` khác bị chặn. Script `oauth:dev-client` từ chối chạy khi `BETTER_AUTH_URL` không phải localhost.

Giới hạn đã biết: vai chỉ được kiểm ở bước đồng ý. Đổi vai qua trang admin xoá token và consent, nhưng `scripts/seed-demo.js` đặt lại vai tài khoản demo mà không xoá; T71 phải kiểm lại vai của `sub` ở mỗi request. Trang `/oauth/dong-y` chưa đặt `frame-ancestors` (cookie SameSite=Lax đã giảm rủi ro), để việc sau.

## 5. Kết nối Claude thật

- `BETTER_AUTH_URL` phải là địa chỉ **HTTPS công khai** mà máy chủ Claude gọi tới được (không dùng `localhost`, IP nội bộ). Production thiếu biến này thì ứng dụng báo lỗi khi khởi động.
- `issuer`, `resource` trong metadata được dựng từ `BETTER_AUTH_URL`; sai địa chỉ thì Claude sẽ từ chối token.
- Không ghi khoá bí mật, mật khẩu vào tài liệu hay mã nguồn; khoá chỉ nằm trong `.env` trên server.
