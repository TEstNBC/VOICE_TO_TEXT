# T114: nút "Soạn nháp bằng FPT" trong Khu vực cho Claude (thử thay Claude)

Người dùng duyệt hướng A ngày 29/12/2026. Mục đích: thử FPT thay Claude cho phần soạn bản nháp HSBA, bác sĩ vẫn duyệt như cũ.

## Luồng
Bấm nút -> `POST /api/nhap-fpt` `{ "caseId": "CA-001" }` -> server kiểm quyền (hàm dùng chung `getCaseForUser`, chỉ nguồn kho tạm của chính bác sĩ) -> đọc nguồn kho tạm (lời thoại, ảnh ghi chú, ảnh phiếu xét nghiệm) -> gửi FPT (`FPT_LLM_*`, như T106) cùng khung + quy tắc soạn -> kết quả đi qua đúng `saveClaudeDraft` (che PII, lọc dòng không an toàn, lưu `hsba_draft` tối đa 72 giờ) -> hiện ở tab "Nháp từ Claude" để bác sĩ duyệt. Connector Claude giữ nguyên, không đổi.

## Hợp đồng API (hai bên làm song song theo đây)
- `POST /api/nhap-fpt`, body JSON `{ "caseId": string }`.
- 200: `{ "ok": true, "removedCount": number, "link": "/?ca=CA-001&tab=claude" }`.
- 400 (mã ca sai, ca chưa có nguồn nào), 401/403 (chưa đăng nhập, không phải bác sĩ, không có quyền ca, cờ tắt), 429 (đang soạn/quá nhanh), 502 (FPT lỗi, câu chung, không lặp nội dung), 503 (thiếu cấu hình). Luôn `Cache-Control: no-store`. Thông báo lỗi tiếng Việt, câu cố định, không chứa nội dung khám hay thông báo gốc của FPT.
- Cờ `FPT_DRAFT_ENABLED=true` (mặc định tắt, đọc ở `lib/fpt-draft/fpt-draft-mode.js`: `isFptDraftEnabled(env)`); cờ tắt thì route 403 và UI không hiện nút.

## Phần SERVER (agent A) — tệp mới/sửa
- `lib/fpt-draft/fpt-draft-mode.js`: `isFptDraftEnabled(env)`.
- `lib/fpt-draft/fpt-chat.js`: gọi chat completion của FPT với văn bản + tối đa vài ảnh (PNG/JPG/WebP; PDF bỏ qua và ghi vào `canh_bao`). Tái dùng hằng/hàm của `lib/ocr/providers/fpt-llm.js` (địa chỉ, khóa, model, lấy chữ sau `</think>`, phân loại lỗi). Có thể export thêm helper từ tệp đó nếu cần nhưng KHÔNG đổi hành vi hàm đang có (test T106 phải xanh).
- `lib/fpt-draft/draft-prompt.js`: dựng lời nhắc từ khung chuẩn `buildDraftSkeleton(caseRecord)`, quy tắc của `lay-khung-hsba.js` (`formatRules`, export thêm nếu cần), và quy tắc soạn của skill (`docs/05-mau/skill-claude-hsba.md` mục 2: không chẩn đoán, không kê đơn/liều, gắn `[Nguồn: ...]`, giữ dòng giữ chỗ). Nhúng thành hằng chuỗi trong code (không đọc tệp docs lúc chạy). Yêu cầu FPT trả đúng một khối JSON `{ "ban_nhap": string, "cho_chua_chac": string[], "canh_bao": string[] }`; phân tích chịu lỗi (lấy khối JSON đầu tiên cân ngoặc; nếu hỏng thì coi cả chữ là `ban_nhap`).
- `lib/fpt-draft/fpt-draft-service.js`: `composeDraftWithFpt({ user, caseId, tempStore, draftStore, env, fetchImpl })`. Kiểm quyền; đọc nguồn bằng `readTempSources`/`listTempSources` (chỉ của chính bác sĩ, còn hạn); chưa có nguồn nào -> 400; chữ lời thoại lấy qua `lib/temp-sources/transcript-text.js` giống tool `lay_loi_thoai`; giới hạn tổng số ảnh và dung lượng (ví dụ tối đa 6 ảnh, 12 MB); gọi FPT; ghi bản nháp bằng `saveClaudeDraft` (store truyền vào, không import tầng DB). Luôn thêm một mục `canh_bao`: "Bản nháp do FPT soạn thử, không phải Claude; bác sĩ rà soát kỹ." Lỗi FPT trả câu chung, không lặp nội dung.
- `app/api/nhap-fpt/route.js`: theo mẫu `app/api/nhap-claude/route.js` và `gop-ho-so` (`validateAdminMutationHeaders` chống CSRF, `getSessionUser`, `checkOcrDoctorAuth`, đọc JSON giới hạn, `Cache-Control: no-store`). Mỗi (bác sĩ, ca) chỉ một lượt soạn đang chạy (trả 429 nếu trùng) và có giới hạn tần suất; timeout 120 giây.
- `.env.example` (thêm `FPT_DRAFT_ENABLED=false` kèm chú thích), `docs/04-van-hanh/trien-khai-vps.md` (thêm 1 dòng bảng biến môi trường).
- Test mới (fetch giả, kho giả trong bộ nhớ như `test/mcp-tools.test.js`, KHÔNG gọi FPT thật, không mốc ngày cố định): chế độ cờ; quyền (bác sĩ khác, ca không tồn tại, chưa đăng nhập, admin); chưa có nguồn; PDF bị bỏ qua; ảnh quá giới hạn; FPT trả JSON hợp lệ / chữ thường / hỏng / rỗng; lỗi FPT (401, 429, 500, timeout) trả câu chung không lộ nội dung; dòng nguy hiểm (chẩn đoán, liều thuốc, số điện thoại) bị bộ lọc bỏ; ghi đè bản nháp cũ; route (CSRF, thiếu JSON, quá lớn, 403 khi cờ tắt); khóa và nội dung khám không xuất hiện trong lỗi.

## Phần GIAO DIỆN (agent B) — tệp mới/sửa
- `components/doctor/fpt-draft-button.js` (mới, dưới 200 dòng): nút "Soạn nháp bằng FPT (thử)" kèm một dòng lưu ý "Thử nghiệm: chỉ dữ liệu giả, nháp do FPT soạn, bác sĩ rà soát kỹ"; trạng thái đang soạn (khóa nút, `aria-busy`), thông báo lỗi tiếng Việt từ `error` của API, thông báo thành công kèm số dòng bị bỏ và nhắc mở tab "Nháp từ Claude". Gọi `POST /api/nhap-fpt` (`fetch`, header JSON, `credentials: same-origin`), không lưu nội dung nào ở trình duyệt. Nút cao tối thiểu 44px (`min-h-11`), dùng được ở 360px.
- Gắn vào `components/doctor/claude-chrome-panel.js` (đang 196 dòng; nếu vượt 199 thì tách phần khác sang tệp riêng, KHÔNG nén code ép dòng) và truyền cờ từ `app/page.js` (`isFptDraftEnabled(process.env)` -> prop `fptDraftEnabled` qua `doctor-workspace.js`). Cờ tắt thì không hiện nút. Nút bị khóa khi ca bị khóa/đang ghi âm/đang đọc nguồn như các nút lân cận (xem các prop `isLocked`, `isSourceBusy`, `isRecordingBusy`).
- Sau khi soạn xong phải làm bản nháp mới hiện ra: tìm cách tab/khung "Nháp từ Claude" tải lại (xem `hooks/use-claude-draft.js`, `lib/claude-draft/client.js`) và dùng lại, không tự viết cách mới nếu đã có.
- Test tĩnh/giao diện theo mẫu các test hiện có (đọc mã nguồn): nút chỉ hiện khi cờ bật, có `min-h-11`, gọi đúng `/api/nhap-fpt`, có dòng "chỉ dữ liệu giả", không `console.*`, không lưu nội dung vào `localStorage`.

## Ràng buộc chung (AGENTS.md)
Chỉ dữ liệu giả, mã ca không tên. KHÔNG đọc `.env*` (chỉ `.env.example`). Không log nội dung khám, không lưu thêm gì ngoài `hsba_draft` có sẵn (tối đa 72 giờ). Không thêm thư viện. Mỗi tệp < 200 dòng (kể cả dòng trống), comment tiếng Việt, không `console.*`. Không đổi hành vi của connector Claude, OCR FPT (T106), bộ lọc nháp (`lib/claude-draft/**` ngoài việc gọi `saveClaudeDraft`). Không sửa `lib/merge/**`. Không chạm `components/doctor/{draft-offer,handwriting-review-hint,inline-confirm,temp-source-bar,word-paper*}.js` nếu không cần. Mốc ngày trong test phải tính theo đồng hồ hoặc mốc rất xa (2099).

## Tiêu chí nghiệm thu
`npx eslint .`, `node --test` các test mới, `npm test`, `npm run build` đều đạt (trừ test `project-layout-rules` lỗi riêng do `.git` của worktree). Báo: tệp đổi/tạo, số dòng, số test, điều chưa chắc.
