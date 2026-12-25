# Kế hoạch T70: đăng nhập OAuth cho connector Claude (đã duyệt 25/12/2026)

Brief gốc: `docs/giao-viec/t70-dang-nhap-oauth-connector.md`. Thư viện đã cài ở commit trước (better-auth 1.7.32, @better-auth/mcp, @better-auth/cimd, @modelcontextprotocol/server, zod). KHÔNG cài thêm gói nào khác, trừ việc khai báo `@better-auth/oauth-provider` 1.7.32 (đã có sẵn trong node_modules) vào `package.json`.

## Mục tiêu
Website thành máy chủ cấp quyền OAuth 2.1 cho tài nguyên `<BASE>/api/mcp`. Bác sĩ (vai `doctor`) bấm Connect trong Claude → đăng nhập → bấm "Cho phép" → Claude nhận token gắn với tài khoản đó. Admin/vai khác luôn bị từ chối và được ghi nhật ký quản trị. Route `/api/mcp` làm ở T71, KHÔNG làm trong T70.

## Quyết định đã chốt
1. Chỉ nhận client CIMD từ origin `https://claude.ai` (`isMetadataDocumentUrlAllowed`). DCR tắt.
2. Bật refresh token: scope `hsba:doc`, `hsba:ghi-nhap`, `offline_access` (không `openid`). Access token 900 giây, refresh token 30 ngày, `refreshTokenReuseInterval: 0`.
3. `clientPrivileges: () => false` (mặc định thư viện cho mọi phiên tạo client: lỗ hổng). `grantTypes: ["authorization_code","refresh_token"]`.
4. Endpoint thật nằm dưới `/api/auth` (`/api/auth/oauth2/authorize|token|consent|userinfo`, `/api/auth/jwks`). Issuer = `<BASE>/api/auth`.
5. Bảng OAuth viết tay ở 2 tệp riêng; KHÔNG sửa `lib/db/schema.js` (tránh đụng T69).

## Sự thật về thư viện (đã đối chiếu mã trong node_modules)
- `mcp(options)` nhận tuỳ chọn OAuth Provider dạng phẳng + `resource`, `refreshTokenReuseInterval` (mặc định 30 → đặt 0). `resource` phải HTTPS, riêng localhost được HTTP; kiểm ngay lúc tạo.
- `cimd({ fetchClientMetadataResource, metadataProfile: "mcp-2026-07-28", isMetadataDocumentUrlAllowed })`, `fetchClientMetadataResource` import từ `@better-auth/cimd/node`.
- `jwt({ disableSettingJwtHeader: true })` + `disabledPaths: ["/token"]`.
- `/.well-known/*` ở gốc: plugin xử lý trong `onRequest` (chạy trước kiểm basePath), nên chỉ cần route Next ở gốc gọi `auth.handler(request)`. Plugin phục vụ `/.well-known/oauth-protected-resource[/api/mcp]` và `/.well-known/oauth-authorization-server/api/auth`.
- Refresh token chỉ cấp khi có scope `offline_access`, và vẫn sống khi phiên bị xoá → admin đổi vai / thu hồi phiên phải xoá thêm token + consent OAuth.
- Đã có consent đủ scope thì authorize bỏ qua trang đồng ý.
- Trang đăng nhập: gửi nguyên `location.search.slice(1)` dưới tên `oauth_query`; plugin trả JSON `{ redirect: true, url }`.
- Phía server: `verifyOAuthQueryParams(query, secret)` từ `@better-auth/oauth-provider`, secret = `(await auth.$context).secret`; `auth.api.getOAuthClientPublic({ query:{client_id}, headers })`; `auth.api.oauth2Consent({ body:{accept, scope?, oauth_query}, headers })` → `{ redirect:true, url }`.
- Ánh xạ kiểu cột: `string[]` → `text().array()`, `json` → `jsonb`, `date` → `timestamp`, `number` → `integer`. Adapter tự kiểm schema lúc chạy.

## Hợp đồng chung (Phần A viết, Phần B chỉ import)
- `lib/oauth/config.js`: `MCP_SCOPES` (`["hsba:doc","hsba:ghi-nhap","offline_access"]`), `SCOPE_LABELS` (câu tiếng Việt cho từng scope), `getMcpResource(baseUrl)` → `<base>/api/mcp`, `CIMD_ALLOWED_ORIGINS = ["https://claude.ai"]`, `ACCESS_TOKEN_SECONDS = 900`, `REFRESH_TOKEN_SECONDS = 2592000`.
- `lib/oauth/consent-policy.js`: `decideConnectorConsent(user)` → `{ allow, reason: "doctor"|"not_doctor"|"no_session" }`. Hàm thuần, mặc định chặn.

## Phần A: lõi server, DB, test (agy Neon)
1. `lib/auth.js`: thêm `jwt`, `mcp`, `cimd` như trên; `mcp({ loginPage:"/login", consentPage:"/oauth/dong-y", resource: getMcpResource(base), scopes: MCP_SCOPES, refreshTokenReuseInterval:0, clientPrivileges:()=>false, grantTypes:[...], accessTokenExpiresIn, refreshTokenExpiresIn })`; `hooks.before` từ consent-guard; `schema` gộp bảng cũ + 2 tệp mới. Thiếu `BETTER_AUTH_URL`: dev dùng `http://localhost:3000`, production báo lỗi rõ.
2. `lib/oauth/config.js`, `lib/oauth/consent-policy.js` theo hợp đồng.
3. `lib/oauth/consent-guard.js`: `createAuthMiddleware` (từ `better-auth/api`), chỉ áp cho `ctx.path === "/oauth2/consent"`; đọc phiên bằng `getSessionFromCtx`; bị chặn → `persistAuditEvent({ category:"mcp", tone:"alert", action:"Chặn cấp quyền connector", actorEmail, actorRole })` (không ghi scope/query/token/client_id) rồi trả `{ context: { body: { ...ctx.body, accept:false } } }`.
4. `lib/db/schema-oauth.js` (jwks, oauthClient, oauthResource, oauthClientResource, oauthClientAssertion) và `lib/db/schema-oauth-token.js` (oauthAccessToken, oauthRefreshToken, oauthConsent). Đủ trường theo `schema` của `@better-auth/oauth-provider` 1.7.32; `user_id` → `onDelete: cascade`; `session_id` → set null. Chỉ import `{ user, session }` từ `./schema.js`.
5. `drizzle.config.js`: `schema` là mảng 3 tệp.
6. `app/.well-known/[...path]/route.js`: `GET`, `HEAD` gọi `auth.handler(request)`.
7. `lib/admin/audit-persist.js`, `lib/admin/audit-merge.js`: cho phép category `mcp`.
8. `lib/admin/admin-queries.js`: `updateManagedUserRole` và `revokeManagedUserSessions` xoá thêm `oauth_refresh_token`, `oauth_access_token`, `oauth_consent` của người đó.
9. `scripts/tao-client-oauth-dev.mjs` + script npm `oauth:dev-client`: dừng nếu `NODE_ENV=production`; ghi thẳng `oauth_client` + `oauth_client_resource` (API tạo client, kể cả `adminCreateOAuthClient`, bị `clientPrivileges` chặn có chủ đích) tạo client "MCP Inspector (dev)"; từ chối khi `BETTER_AUTH_URL` không phải localhost (redirect `http://localhost:6274/oauth/callback` và `/oauth/callback/debug`, `token_endpoint_auth_method:"none"`, grant như trên, scope 3 cái); chỉ in `client_id`.
10. `package.json`: khai báo `@better-auth/oauth-provider` 1.7.32, script mục 9. `.env.example`: ghi chú `BETTER_AUTH_URL` phải là địa chỉ HTTPS công khai mà Claude gọi tới.
11. `test/oauth-connector.test.js`: kiểm tĩnh `lib/auth.js`, test policy, test category `mcp`, test admin-queries có xoá bảng oauth.

## Phần B: giao diện, proxy, tài liệu (agy Carbon, chạy sau Phần A)
1. `proxy.js`: cho qua `/.well-known` và `/.well-known/*` (cả `matcher`). `/oauth/dong-y` vẫn bắt đăng nhập.
2. `app/login/page.js` (sửa ít nhất): có `sig=` trong `location.search` → thêm `oauth_query`; khi ok đọc JSON, `redirect === true` và `url` là đường tương đối hoặc `https:` → `location.replace(url)`, còn lại về `/`.
3. `app/oauth/dong-y/page.js` (server): `await searchParams`, dựng `URLSearchParams` (append từng phần tử cho khoá lặp), `verifyOAuthQueryParams` sai/hết hạn → "Liên kết đã hết hạn, hãy bấm Connect lại trong Claude"; lấy phiên, chạy policy, `getOAuthClientPublic` để hiện tên client + host của `client_id`, ghi chú "tên do ứng dụng tự khai".
4. `components/oauth/consent-form.js` (client, không đọc `process.env`, không `console`): bác sĩ thấy danh sách quyền từ `SCOPE_LABELS`, nút "Cho phép" / "Từ chối" (cao ≥ 44px) → `POST /api/auth/oauth2/consent` `{accept, oauth_query}` → `location.replace(url)`. Không phải bác sĩ: thông báo và tự gửi `accept:false` đúng 1 lần (dùng ref chống chạy 2 lần). Dùng được ở 360px.
5. `components/admin/access-log-panel.js`: thêm bộ lọc "Connector Claude" cho category `mcp`.
6. `docs/02-ky-thuat/2026-12-25-connector-oauth.md` (< 200 dòng): luồng, 2 scope, cách thu hồi, cách thử với MCP Inspector. Thêm 1 dòng vào `docs/README.md`.
7. `test/oauth-dong-y-ui.test.js`: proxy cho qua `/.well-known/oauth-protected-resource` và `/api/auth/oauth2/authorize`, chặn `/oauth/dong-y` khi không cookie; login có `oauth_query`; `components/oauth` không `console`, không `process.env`.

## Bảo mật
- Không ghi token, scope, client_id, query vào log hay nhật ký. Không `console.*` trong app/lib/components/hooks.
- Login chỉ chuyển trang theo `url` server trả khi chính nó đã gửi `oauth_query`, và chỉ nhận đường tương đối hoặc `https:`.
- Access token JWT còn hiệu lực tới khi hết hạn: T71 phải kiểm lại vai của `sub` ở mỗi request (ghi vào tài liệu).
- Bảng OAuth không chứa dữ liệu ca khám.

## Tiêu chí nghiệm thu
Tự động:
1. `npm run lint`, `npm test`, `npm run build` đạt.
2. `lib/auth.js` có `mcp(`, `cimd(`, `jwt(`, `refreshTokenReuseInterval: 0`, `clientPrivileges`; không có `allowDynamicClientRegistration: true`, không có `oauthProvider(`.
3. `decideConnectorConsent`: doctor → allow; admin, vai rỗng, null, thiếu id → chặn.
4. Proxy cho qua `/.well-known/oauth-protected-resource`, `/api/auth/oauth2/authorize`; chặn `/oauth/dong-y` khi không cookie.
5. `persistAuditEvent({category:"mcp"})` giữ `mcp`; `mergeAdminAccessLogs` giữ `mcp`.
6. Tệp mới/sửa < 200 dòng; không `console.` trong app/lib; `components/oauth` không `process.env`.

Chạy tay (Claude Code làm, DB tạm, localhost):
7. `/.well-known/oauth-protected-resource/api/mcp` trả `resource` = `<BASE>/api/mcp`, có `hsba:doc`, `hsba:ghi-nhap`.
8. `/.well-known/oauth-authorization-server/api/auth` có `issuer` = `<BASE>/api/auth`, không có `registration_endpoint`.
9. `POST /api/auth/oauth2/create-client` bằng cookie bacsi1 bị từ chối.
10. Luồng đủ với client dev: authorize → `/login` → `/oauth/dong-y` → Cho phép → đổi code lấy access + refresh token. 360px không tràn.
11. Admin: bị chuyển về với `access_denied`; `/admin` có 1 dòng "Connector Claude", không kèm token/scope.
12. bacsi1 bấm Từ chối: `access_denied`, `oauth_consent` trống.
13. Refresh 1 lần được token mới; dùng lại refresh cũ bị từ chối.
14. Admin thu hồi phiên bacsi1: refresh cũ bị từ chối, bảng `oauth_*_token` của bacsi1 trống.
