# T70: đăng nhập OAuth để Claude kết nối bằng tài khoản bác sĩ

## Vấn đề
Bác sĩ thêm connector vào Claude Pro của mình. Lần đầu bấm Connect, Claude mở trang đăng nhập website; đăng nhập và bấm Cho phép xong thì Claude nhận token gắn với đúng tài khoản bác sĩ đó. Người dùng đã đồng ý cài thư viện (25/12/2026). Tài liệu: https://better-auth.com/docs/plugins/mcp và https://claude.com/docs/connectors/custom/add-unlisted

## Bước 0 (planner làm trước, báo người dùng rồi mới code)
- Đọc tài liệu plugin MCP của Better Auth bản hiện hành, xác nhận chạy được với `better-auth` đang cài (1.7.30). Nếu cần nâng bản thì báo số bản và thay đổi lớn, chờ người dùng đồng ý.
- Cài: `@better-auth/mcp`, `@better-auth/cimd`, `@modelcontextprotocol/server`, `zod` (ghi số bản vào kế hoạch).

## Cần làm
1. `lib/auth.js`: thêm plugin `jwt()` (theo hướng dẫn plugin MCP), `mcp({ loginPage: "/login", consentPage: "/oauth/dong-y", resource: <BETTER_AUTH_URL>/api/mcp })`, `cimd()` theo đúng cấu hình tài liệu. KHÔNG bật Dynamic Client Registration. KHÔNG thêm `oauthProvider()` riêng. Đặt `refreshTokenReuseInterval: 0`.
   - Hai phạm vi (scope): `hsba:doc` (đọc nguồn ca, khung HSBA) và `hsba:ghi-nhap` (ghi bản nháp).
2. Bảng của plugin: sinh schema Drizzle bằng CLI của Better Auth, thêm vào `lib/db/schema.js`, chạy `npm run db:push` trên máy dev. Cập nhật comment đầu file schema.
3. Trang `/login`: sau khi đăng nhập, nếu URL có tham số OAuth thì quay lại luồng OAuth (theo tài liệu plugin), không về trang chủ.
4. Trang mới `app/oauth/dong-y/page.js`: "Claude muốn kết nối với tài khoản của bạn để: đọc ảnh ghi chú, phiếu xét nghiệm, lời thoại của các ca của bạn; ghi bản nháp HSBA để bạn duyệt. Claude không duyệt và không xoá được hồ sơ." Nút Cho phép / Từ chối, dùng được ở 360px.
   - Tài khoản `admin` hoặc vai khác `doctor`: luôn từ chối, ghi cảnh báo vào nhật ký quản trị (`persistAuditEvent`, category `mcp`, không ghi nội dung).
5. `proxy.js`: cho `/.well-known/` và `/oauth2/` đi qua không chuyển hướng (giống nhánh `/api/`); `/oauth/dong-y` vẫn bắt buộc đăng nhập.
6. `.env.example`: ghi chú `BETTER_AUTH_URL` phải là địa chỉ HTTPS công khai mà Claude gọi tới (khi thử dùng địa chỉ đường hầm Cloudflare).
7. `docs/02-ky-thuat/`: tệp mới `2026-12-xx-connector-oauth.md` mô tả luồng đăng nhập, 2 scope, cách thu hồi (bác sĩ gỡ connector trong Claude; admin khoá tài khoản thì token hết dùng được). Thêm 1 dòng vào `docs/README.md`.

## Cấm
Không bật đăng ký client tự do. Không cho admin cấp quyền. Không log token. Không sửa `/api/mcp` (để T71). File dưới 200 dòng. Không commit, push, tạo PR.

## Test (`test/oauth-connector.test.js`, dưới 200 dòng)
- Tĩnh: `lib/auth.js` có `mcp(` và `cimd(`, không có `allowDynamicClientRegistration: true`, không có `oauthProvider(`.
- Hàm quyết định đồng ý (tách ra `lib/oauth/consent-policy.js` để test): doctor → cho phép; admin, vai rỗng, chưa đăng nhập → từ chối.
- `proxy.js` bỏ qua `/.well-known/oauth-protected-resource` và `/oauth2/authorize`.

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt. Trên máy dev: `curl http://localhost:3000/.well-known/oauth-protected-resource` trả JSON có `resource` đúng; MCP Inspector (`npx @modelcontextprotocol/inspector`) đi hết luồng đăng nhập bằng `bacsi1` và nhận token.
