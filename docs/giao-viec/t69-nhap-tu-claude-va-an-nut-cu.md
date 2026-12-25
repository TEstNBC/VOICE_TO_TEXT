# T69: bản nháp HSBA từ Claude, tab duyệt và ẩn nút AI cũ

## Vấn đề
Connector (T71) sẽ ghi bản nháp HSBA do Claude lập. Website cần chỗ lưu bản nháp đó, tab để bác sĩ xem và đưa vào bản nháp hiện có, và xoá dữ liệu tạm khi bác sĩ duyệt. Người dùng cũng đã chốt: giữ các nút AI cũ (Đọc chữ, Đọc phiếu XN, Gộp hồ sơ) trong code nhưng ẩn trên giao diện, bật lại khi được phép dùng API. Đây là bước ⑦ ⑧ ⑨ trong sơ đồ.

## Cần làm
1. `lib/db/schema.js`: bảng `hsba_draft`: `id` (`hd_<uuid>`), `user_id` (khoá ngoại, cascade), `case_id`, `draft` bytea mã hoá bằng `lib/temp-sources/crypto.js` (JSON gồm `banNhap` text, `choChuaChac` mảng chuỗi, `canhBao` mảng chuỗi), `status` (`cho_duyet` | `da_nhan` | `bo`), `created_at`, `expires_at` (cùng TTL với T67). Unique (`user_id`, `case_id`) để ghi lại thì đè.
2. `lib/claude-draft/draft-service.js` (nhận `store` để test):
   - `saveClaudeDraft({ user, caseId, banNhap, choChuaChac, canhBao, store })`: kiểm quyền như T67; chuẩn hoá NFKC; `maskResidualPii` cho cả 3 trường; bỏ từng dòng mà `containsUnauthorisedDiagnosisOrRx` hoặc `isBlockedSectionHeading` chặn, và thêm cảnh báo "Đã bỏ 1 dòng không an toàn" cho mỗi dòng bị bỏ; giới hạn `banNhap` ≤ 60.000 ký tự, mỗi mảng ≤ 50 mục. Trả `{ saved: true, expiresAt }`.
   - `loadClaudeDraft`, `markClaudeDraft({ status })`, `deleteClaudeDraft`.
   - Giả định cần kiểm: `banNhap` phải cùng định dạng văn bản mà `parseDraftForVietYTemplate` đọc được (như bản `composeVietYDraft` tạo ra). Nếu không cùng, ghi rõ định dạng chuẩn vào `docs/02-ky-thuat/` để T72 (skill) theo đúng.
3. Route `app/api/nhap-claude/route.js` (`no-store`, bảo vệ như `/api/ghi-chu-viet-tay`): `GET ?caseId=`, `PATCH` (đổi trạng thái `da_nhan`/`bo`), `DELETE`. KHÔNG có `POST` từ trình duyệt; chỉ connector ghi (T71).
4. Giao diện:
   - Thêm chế độ thứ ba "🤖 Nháp từ Claude" vào `components/doctor/draft-mode-tabs.js`, chỉ hiện khi ca có bản nháp `cho_duyet`.
   - Component mới `components/doctor/claude-draft-panel.js`: cảnh báo ở đầu (khung đỏ nhạt), văn bản nháp với mỗi chỗ `[?]` tô vàng, nút "Đưa vào bản nháp" (gọi `dispatchWorkflow(id, { type: "EDIT_DRAFT", text })` như `use-case-drafts.js`, rồi `PATCH da_nhan`) và nút "Bỏ". Dùng được ở 360px.
   - Khi ca chuyển sang `approved` (`transitionCaseWorkflow`): gọi `DELETE /api/nguon-tam` và `DELETE /api/nhap-claude` cho ca đó.
5. Ẩn nút AI cũ: thêm cờ server `SHOW_API_AI_BUTTONS` (mặc định `false`) vào `.env.example`. Trang server đọc cờ và truyền xuống workspace dạng prop; components KHÔNG đọc `process.env`. Khi `false`: ẩn các nút Đọc chữ trong ảnh/PDF, Đọc phiếu xét nghiệm, Gộp hồ sơ, Tìm triệu chứng (`/api/loc-trieu-chung`, thêm ở T64) và nút chạy chuỗi agent nếu có. Các route API giữ nguyên, nhưng trả 403 "Tính năng đang tắt" khi cờ `false`, để không ai gọi thẳng được.

## Cấm
Không xoá code của nút cũ. Không có đường nào để trình duyệt tự tạo bản nháp Claude. Không log nội dung nháp. Không thêm thư viện. Mỗi file dưới 200 dòng. Không commit, push, tạo PR.

## Test (`test/claude-draft.test.js`, dưới 200 dòng)
- Dòng "Kê đơn: Paracetamol" không liều bị bỏ và sinh cảnh báo; SĐT giả bị che; bacsi1 không đọc được nháp CA-004; admin 403.
- Nháp quá hạn không trả ra.
- Cờ `SHOW_API_AI_BUTTONS=false` → `/api/doc-chu`, `/api/doc-phieu-xn`, `/api/gop-ho-so`, `/api/loc-trieu-chung` trả 403; `true` → chạy như cũ (test service, không gọi mạng, `DEMO_MODE=true`).

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt. Trên máy dev: chèn tay 1 nháp giả cho CA-001 qua script test, thấy tab Nháp từ Claude, bấm Đưa vào bản nháp thì tờ Word có nội dung, duyệt xong thì `GET /api/nguon-tam` và `/api/nhap-claude` đều rỗng. Nút AI cũ không hiện.
