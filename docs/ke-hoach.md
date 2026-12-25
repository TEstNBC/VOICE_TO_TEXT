# Kế hoạch T69: bản nháp HSBA từ Claude

  Người dùng duyệt ngày 25/12/2026, đồng ý cả ba đề xuất. Nền: `main` đã có T68 (PR #94). Brief gốc: `docs/giao-viec/t69-nhap-tu-claude-va-an-nut-cu.md`; chỗ nào khác brief thì theo kế hoạch này.
  
  ## Mục tiêu
  Có chỗ lưu mã hoá 72 giờ cho bản nháp do Claude lập. Bác sĩ xem ở tab riêng, đưa vào bản nháp mà không mất chữ đang có. Duyệt xong thì xoá cả nguồn tạm lẫn nháp Claude. T69 chỉ có hàm ghi ở service; connector gọi ở T71.

  ## Điểm khác brief và lý do

  | Brief | Kế hoạch | Lý do (đã thấy trong code) |
  | --- | --- | --- |
  | `SHOW_API_AI_BUTTONS` | Không làm | T66 đã đủ: 5 route AI đều gọi `checkAiApiMode`; 4 nút và chuỗi agent đều theo cờ. `DEMO_MODE=true` vẫn làm nút hiện. |
  | `isBlockedSectionHeading` cho từng dòng | Chỉ áp cho dòng IN HOA lạ | Hàm chặn mọi dòng có `:` và mọi tiêu đề ngoài danh sách, nên sẽ xoá gần hết nháp, kể cả `1/ THÔNG TIN...`. |
  | `containsUnauthorisedDiagnosisOrRx` cho từng dòng | Bỏ qua dòng khung khớp nguyên văn | Hàm chặn cả dòng của mẫu: `6/ ĐỊNH HƯỚNG ĐIỀU TRỊ`, `YBS kết luận: [BS điền]`, `Mục 7/–12/ Phác đồ...`. |
  | `banNhap` ≤ 60.000 ký tự | Đầu vào ≤ 60.000, sau khi lọc ≤ 11.000 | `WORD_MAX_DRAFT_LEN = 12000`: Word cắt phần dư mà không báo. |
  | NFKC | Lưu bản NFC, chỉ soát an toàn trên bản sao NFKC | Giữ `10⁹`, `m²`. |
  | `EDIT_DRAFT` với cả văn bản | Ghép từng ô bằng `applyAiDraft` | `EDIT_DRAFT` ghi đè hết. `applySyncedDraft` vẫn gọi `EDIT_DRAFT` bên trong. |
  | Mỗi dòng bị bỏ một cảnh báo | Gộp theo mục: "Đã bỏ 2 dòng không an toàn ở Mục 2(a)..." | Tránh hàng chục dòng giống nhau. |
  | Trạng thái `bo` | Bỏ trạng thái này; nút "Bỏ" xoá hẳn bản nháp | Người dùng chọn: không để dữ liệu nằm lại tới 72 giờ. |
| `PATCH` theo ca | `PATCH` kèm `id` bản nháp | Claude có thể ghi bản mới khi bác sĩ đang xem bản cũ. |

  ## Định dạng `banNhap`: kết quả kiểm giả định
  - **Đọc được** nếu cùng dạng `composeVietYDraft`: đủ 6 mục lớn, các mục con 2(a)-(c), 4(a)-(g), và Phụ lục A.
  - `parseDraftForVietYTemplate` nhận **mảng dòng**. Truyền chuỗi thì ra rỗng, nên phải `split(/\r?\n/)`.
  - Thiếu một tiêu đề thì `isDraftStructureBroken` đúng và tự ghép dừng.
  - Dòng kết thúc đúng `[Nguồn: xét nghiệm]` **bị Word bỏ qua**, vì Word lấy bảng từ `labItems` trên trình duyệt. Sau F5 `labItems` rỗng nên số liệu mất khỏi Word. Khi lưu, đổi nhãn thành `[Nguồn: phiếu xét nghiệm, Claude đọc]`.
  - Khung lấy từ `composeVietYDraft({ caseRecord })` không nguồn, không viết tay lại. T71 dùng cùng hàm này.

  ## Việc từng tệp

  ### PHẦN A: server
  **1. Tách schema.** Không đổi `drizzle.config.js` hay nơi import nào.
  - `lib/db/schema-auth.js` (mới): `user`, `session`, `account`, `verification`.
  - `lib/db/schema-temp.js` (mới): `bytea`, `caseSourceTemp`, `hsbaDraft`; import `user` từ `schema-auth.js`.
  - `lib/db/schema.js`: `export *` từ hai tệp trên, import `user`; giữ `adminAuditLog`, `handwritingNote`, `agentRun`, `agentStep` (test đang đọc bảng `handwriting_note` ở đây).
  - `hsba_draft`: các cột như brief; unique (`user_id`, `case_id`); index `expires_at`; check `status` chỉ gồm `cho_duyet`, `da_nhan`. Giờ do Node đặt.

  **2. `lib/temp-sources/transcript-text.js` (sửa).** Tách `normalizeForStore(text)` (NFC, fullwidth, ký tự vô hình, gạch nối). `prepareTranscriptForStore` gọi lại, kết quả không đổi.

  **3. `lib/claude-draft/draft-format.js` (mới)**
  - `buildDraftSkeleton(caseRecord)`: chuỗi khung chuẩn.
  - `sanitizeClaudeDraft({ banNhap, caseRecord })` trả `{ ok, text, removed, error }`:
    1. Tách ô bằng `extractEditableBlocksFromDraft`. Thiếu ô thì báo lỗi kèm tên từ `DRAFT_BLOCK_TITLES`.
    2. Lọc từng dòng; dòng trùng nguyên văn khung thì giữ.
    3. Che PII **theo dòng**, vì mẫu "Họ tên:" có thể nuốt dòng kế tiếp.
    4. Bỏ gạch đầu dòng và nhãn nguồn, rồi soát trên bản NFKC như A5. Bản NFKC còn PII thì bỏ dòng.
    5. Ghép các ô vào khung bằng `replaceEditableBlockInDraft`, nên tiêu đề luôn là của mẫu. Chữ ngoài các ô bị bỏ và tính vào cảnh báo.
  - `removed`: `[{ section, count }]`, không kèm nội dung.

  **4. `lib/claude-draft/draft-queries.js` (mới)**, export `claudeDraftStore`:
  - `upsertDraft({ userId, caseId, payload })`: ghi đè thì **đổi cả `id`**, `status` về `cho_duyet`, đặt hạn mới.
  - `readDraft({ userId, caseId })`, `deleteDraft({ userId, caseId, id })`: khoá theo user và ca; có `id` thì chỉ xoá đúng bản đó, trả số dòng. `purgeExpiredDrafts()`.
  - `updateStatus({ userId, caseId, id, status })`: chỉ `UPDATE` khi đúng `id`, còn hạn, đang `cho_duyet` hoặc `da_nhan`. Trả số dòng.
  - AAD riêng: `JSON.stringify(["hsba_draft", userId, caseId, id])`.

  **5. `lib/claude-draft/draft-service.js` (mới)**, nhận `store`, không import DB. Quyền: `checkOcrDoctorAuth(user, "xem bản nháp từ Claude")` rồi `getCaseForUser`.
  - `saveClaudeDraft({ user, caseId, banNhap, choChuaChac = [], canhBao = [], store })` trả `{ saved: true, expiresAt, removed }`. Hai mảng ≤ 50 mục, mỗi mục ≤ 500 ký tự, cũng che PII và lọc.
  - `loadClaudeDraft` trả `{ draft: null | { id, status, banNhap, choChuaChac, canhBao, createdAt, expiresAt } }`. Dọn quá hạn trước. Trả cả bản `da_nhan`.
  - `markClaudeDraft({ user, caseId, id, status, store })`: `status` chỉ nhận `da_nhan`.
- `deleteClaudeDraft({ user, caseId, id, store })`: không có `id` thì xoá bản của ca (dùng khi duyệt), không có dòng nào vẫn là thành công. Có `id` (dùng cho nút "Bỏ") mà không xoá được dòng nào thì trả 409, để không xoá nhầm bản mới Claude vừa ghi.

  | Mã | Câu báo |
  | --- | --- |
  | 400 | "Bản nháp đang trống." |
  | 400 | "Bản nháp quá dài, hãy rút gọn dưới 11.000 ký tự." |
  | 400 | "Bản nháp thiếu mục: {tên mục}. Hãy giữ đủ tiêu đề của mẫu." |
  | 400 | "Bản nháp ghi mã ca khác với ca đang lưu." (so dòng "Mã ca khám:") |
  | 400 | "Danh sách chỗ chưa chắc hoặc cảnh báo không hợp lệ." |
  | 400 | "Mã hoặc trạng thái bản nháp không hợp lệ." |
  | 409 | "Bản nháp này đã được thay, đã xoá hoặc hết hạn. Hãy tải lại." |
  | 503 | "Chưa xử lý được bản nháp từ Claude lúc này, vui lòng thử lại." |

  **6. `app/api/nhap-claude/route.js` (mới)**, theo mẫu `app/api/nguon-tam/route.js`: `GET ?caseId=`, `PATCH { caseId, id, status }`, `DELETE { caseId, id? }`. Có `no-store`, `try/catch` không dùng biến lỗi. KHÔNG có `POST`/`PUT`, không import `saveClaudeDraft`, không gọi `checkAiApiMode`.

  **7. `scripts/xoa-nguon-tam.mjs` (sửa).** Chạy cả hai hàm dọn bằng `Promise.allSettled`, để thiếu một bảng vẫn dọn được bảng kia. Có lỗi thì thoát mã 1. In: "Đã xoá X bản nguồn tạm và Y bản nháp Claude quá hạn."

  **8. Test và tài liệu**
  - `test/claude-draft.test.js` (service, định dạng), `test/claude-draft-queries.test.js` (pool giả như `temp-queries.test.js`, kiểm tĩnh route).
  - `test/e2e-flow-audit.test.js`: thêm route vào `API_ROUTES` trên cùng dòng.
  - `docs/02-ky-thuat/dinh-dang-nhap-claude.md` (mới) và 1 dòng ở `docs/README.md`.
  - `README.md`, `scripts/README.md`, `trien-khai-vps.md`: nhắc bảng mới và `npm run db:push`.
  - `huong-dan-khoi-tao.md`: đổi khoá thì xoá thêm `DELETE FROM hsba_draft;`.
  - `sao-luu-va-khoi-phuc.md`: **đã đúng, không sửa**. Cả 2 lệnh `pg_dump` và lệnh `DROP TABLE` đều có `hsba_draft`.

  ### PHẦN B: logic trình duyệt
  **9. `lib/claude-draft/client.js` (mới).** `fetchClaudeDraft({ caseId, fetchImpl })`, `patchClaudeDraft({ caseId, id, status, fetchImpl })`, `removeClaudeDraft({ caseId, id, fetchImpl })`, trả `{ ok, status, data }` (mẫu: `lib/temp-sources/client-sync.js`). `splitUncertainParts(text)` dùng `extractUncertainOcrItems` để tách đoạn cần tô vàng.

  **10. `lib/claude-draft/accept-plan.js` (mới).** `planClaudeDraft({ draft, sync, fresh, skeleton, claudeText, allowReplace })` trả `{ result, next }`:
  - `invalid`: nháp Claude rỗng hoặc sai mẫu.
  - `pending`: còn `offers` chưa chọn, vì `applyAiDraft` sẽ xoá chúng.
  - `needs_confirm`: nháp hiện có mất tiêu đề và chưa `allowReplace`.
  - `applied`: gọi `applyAiDraft` với `sync.base` là **các ô của khung trống**. Ô trống được điền; ô đã có chữ thì giữ và đưa bản Claude vào `offers`.

  Không gọi thẳng `handleAiMerged`: hàm này coi ô tự ghép là "chưa sửa" và thay luôn. Ghi chú bác sĩ ở mục 4(g) không được gửi cho Claude, nên sẽ biến mất.

  **11. `hooks/use-auto-draft.js` (sửa).** Thêm `acceptClaudeDraft(targetCaseId, text, { allowReplace })` chạy trong `applySyncedDraft`. Trả `result` ở trên, hoặc `"locked"`.

  **12. `hooks/use-just-approved.js` (mới).** `useJustApproved({ caseId, workflowStatus, onApproved })`: chỉ gọi khi **cùng một ca** chuyển từ khác `approved` sang `approved`. Tách hàm thuần `isJustApproved(prev, next)` để test.

  **13. `hooks/use-claude-draft.js` (mới).** `useClaudeDraft({ caseId, workflowStatus })` trả `{ draft, busy, errorMessage, needsAck, reload, markReceived, discard, remove }`. `busy` là `""`, `"marking"` hoặc `"deleting"`. `markReceived()` gọi `PATCH da_nhan`; lỗi mạng hoặc 503 thì `needsAck = true` để nút "Thử lại" gọi lại; 409 thì tải lại. `discard()` xoá đúng `id` đang xem; `remove()` xoá cả ca (khi duyệt).
  - State theo mã ca, có đếm phiên bản như `use-temp-sources.js`.
  - `GET` khi đổi ca và khi cửa sổ được focus lại; không hỏi liên tục. Dùng `useJustApproved` để gọi `remove`.

  **14.** `test/claude-draft-client.test.js`.

  ### PHẦN C: giao diện
  **15. `components/doctor/sources-grid.js`.** Cách nối đơn giản nhất, không phải đưa hook lên `doctor-workspace.js`: `useJustApproved({ caseId, workflowStatus: currentDraft.workflowStatus, onApproved: temp.remove })`. Nếu đang gửi, `remove()` tự bật cờ dừng rồi dọn.

  **16. `components/doctor/draft-actions.js` (mới).** Chuyển phần chân của `merge-panel.js` (2 nút Lưu, Chốt) sang đây. `merge-panel.js` đang 194 dòng, không đủ chỗ thêm.

  **17. `components/doctor/merge-panel.js`.** Gọi `useClaudeDraft`, thêm prop `onAcceptClaudeDraft`. Mất nháp Claude thì về chế độ `auto`. Lỗi của nháp Claude hiện dưới hàng tab, kể cả khi đang ở tab khác.

  **18. `components/doctor/draft-mode-tabs.js`.** Thêm prop `showClaude`, nhãn "🤖 Nháp từ Claude", nút `min-h-11`.

  **19. `components/doctor/claude-draft-panel.js` (mới)**, gắn `key={draft.id}`:
  - Trạng thái `da_nhan`: tab vẫn hiện tới khi duyệt hoặc hết hạn, ghi "Đã đưa vào bản nháp."; nút đổi thành "Đưa vào lần nữa" (cần vì F5 làm mất bản nháp trên trình duyệt).
- Nút "Bỏ" hỏi lại ngay trong khung: "Xoá hẳn bản nháp này khỏi máy chủ?" với hai nút "Xoá hẳn" và "Giữ lại". Không `window.confirm`.
- Khung đỏ nhạt cho `canhBao`, danh sách `choChuaChac`, mã ca và hạn xoá (`formatExpiry`). Chữ nháp dùng `<mark>`, không `dangerouslySetInnerHTML`.
  - Giải thích: "Ô trống sẽ được điền. Ô đã có chữ được giữ nguyên, bản của Claude hiện bên cạnh để bạn chọn."
  - `needs_confirm`: "Bản nháp hiện có thiếu tiêu đề mục nên không ghép từng ô được. Tiếp tục sẽ thay toàn bộ chữ hiện có." với hai nút "Thay toàn bộ" và "Giữ bản hiện có".
  - `pending`: "Còn ô đang chờ chọn bản mới. Hãy chọn xong rồi đưa nháp Claude vào."
  - `invalid`: "Bản nháp từ Claude sai mẫu nên chưa đưa vào."
  - Ca khoá, đang ghi âm hoặc đang gộp: tắt nút đưa vào, vẫn cho "Bỏ".

  **20. `components/doctor/doctor-workspace.js`.** Thêm `onAcceptClaudeDraft={autoDraft.acceptClaudeDraft}` vào dòng 180 có sẵn. Tệp đang 197 dòng, không thêm dòng nào.

  **21.** `test/claude-draft-giao-dien.test.js` (kiểm tĩnh).

  ## Tranh chấp và trạng thái

  | Tình huống | Xử lý |
  | --- | --- |
  | Claude ghi bản mới khi đang xem bản cũ | `PATCH` trả 409, tải lại, không đánh dấu nhầm bản mới |
  | Đưa vào xong nhưng `PATCH` lỗi | "Đã đưa vào bản nháp nhưng chưa ghi được trạng thái." Nút "Thử lại" chỉ gọi `PATCH`, không ghép lần hai |
  | Duyệt khi `PATCH` đang bay | `PATCH` chỉ `UPDATE`, không tạo lại dòng đã xoá |
  | `DELETE` lỗi khi duyệt | Không chặn việc duyệt; hiện lỗi và nút "Xoá nháp Claude" |
  | Đổi ca khi đang gọi | Kết quả ghi đúng ca cũ |
  | 503 khi tải | "Chưa kiểm tra được nháp từ Claude." và nút "Thử lại" |

  ## Chia phần chạy song song
  A, B, C không sửa trùng tệp và chạy cùng lúc được, vì chữ ký hàm đã chốt ở trên. C chỉ chạy thử được sau khi có A và B. Lint, test, build chạy một lần khi đủ ba phần.

  ## Rủi ro
  - Claude ghi nháp **sau khi** đã duyệt: server không biết ca đã duyệt (trạng thái chỉ ở trình duyệt), nên bản đó còn tối đa 72 giờ.
  - Bộ lọc không có nguồn để đối chiếu nên sẽ bỏ cả câu tiền sử có liều, ví dụ "Đang uống metformin 500 mg". Cảnh báo phải nói rõ mục nào bị bỏ.
  - Tên người đứng một mình vẫn không che được, như T68.
  - Tôi chưa chạy `drizzle-kit` với schema đã tách. Phải thử trên DB riêng, xem lệnh có đòi xoá bảng nào không.
  - Đường dẫn `?ca=...&tab=claude` trong brief T71 chưa có ở trang; để T71 làm.

  ## Tiêu chí nghiệm thu
  **Tự động**
  1. Khung chuẩn qua `sanitizeClaudeDraft` giữ nguyên, `removed` rỗng, `isDraftStructureBroken` là sai.
  2. Khung có số đo, đọc bằng `parseDraftForVietYTemplate(text.split("\n"))`: đúng huyết áp, nhiệt, PI.
  3. "Kê đơn: Paracetamol" (cả dạng fullwidth) bị bỏ, có cảnh báo đúng mục, không lặp lại nội dung.
  4. SĐT giả bị che ở cả 3 trường; `10⁹/L` và `m²` giữ nguyên.
  5. Thiếu mục 5, sai mã ca, quá dài, mảng 51 mục: 400, store không được gọi.
  6. Dòng `[Nguồn: xét nghiệm]` sau khi lưu nằm trong `sec3Notes`.
  7. `bacsi1` với CA-004: 403; admin: 403; chưa đăng nhập: 401; CA-999: 404.
  8. Nháp quá hạn: `draft: null`; bản `da_nhan` vẫn trả ra. `PATCH` hoặc `DELETE` kèm `id` sai: 409; `DELETE` không `id` khi không có nháp: 200.
  9. SQL đọc, sửa, xoá đều khoá theo user và ca; `draft` xuống DB đã mã hoá; ghi đè đổi `id`.
  10. Route không có `POST`/`PUT`, có `no-store`, kiểm header rồi đăng nhập rồi đọc body.
  11. `planClaudeDraft`: ô trống được điền; ô tự ghép, ô bác sĩ sửa và ghi chú 4(g) giữ nguyên, có `offers`.
  12. `isJustApproved` sai khi đổi sang một ca đã duyệt sẵn, đúng khi duyệt ca đang mở.
  13. Mọi tệp code dưới 200 dòng; `package.json` không có thư viện mới; các test cũ vẫn đạt.

  **Chạy tay (DB riêng, dữ liệu giả, `AI_API_ENABLED` và `DEMO_MODE` tắt)**

  14. lint, test, build đạt. `npm run db:push` chỉ thêm `hsba_draft`, không đòi xoá bảng nào.
  15. Script tạm trong `tmp/` gọi `saveClaudeDraft` cho CA-001; focus lại cửa sổ thì tab hiện.
  16. Nháp trống: đưa vào thì tờ Word có nội dung, gồm cả xét nghiệm; tệp .docx cũng có.
  17. Đã sửa một ô: chữ giữ nguyên, bản Claude hiện bên cạnh.
  18. Duyệt xong: `GET /api/nguon-tam` trả `sources: []`, `GET /api/nhap-claude` trả `draft: null`. Lặp lại với mạng chậm khi đang gửi nguồn: vẫn rỗng.
  19. `TEMP_SOURCE_TTL_MINUTES=1`, chờ hết hạn, `npm run temp:purge`: cả hai bảng về 0 dòng.
  20. Màn 360px không cuộn ngang, nút mới cao ít nhất 44px, nút AI cũ không hiện.

## Quyết định của người dùng
1. Ô đã có chữ thì luôn giữ, hiện bản của Claude bên cạnh để chọn từng ô.
2. Đưa vào xong vẫn giữ tab, ghi "Đã đưa vào", tới khi duyệt hoặc hết hạn.
3. Bấm "Bỏ" thì xoá hẳn khỏi máy chủ.

## Luật cho người viết code
- Mỗi lượt chỉ làm đúng PHẦN được giao và chỉ sửa tệp của phần đó; phần khác có người đang làm cùng lúc trong thư mục này. Gọi hàm của phần khác theo đúng tên và chữ ký ghi ở trên, kể cả khi tệp chưa có.
- Chỉ sửa file, làm liền một mạch tới khi xong. Không đọc `.env*` (trừ `.env.example`), `node_modules`, hay ngoài thư mục này. Không gọi `codex_delegate`. Không commit, push.
- Mỗi tệp code dưới 200 dòng, comment tiếng Việt ở chỗ quan trọng, không `console.*` trong app, components, hooks, lib. Không thêm thư viện. Không `setState` ngay trong thân effect (lint chặn).
- Không ghi các từ bị test tĩnh cấm (như `window.confirm`, `localStorage`) kể cả trong comment.

## Lỗi cần sửa (vòng 1, từ reviewer)
Chỉ sửa đúng các mục dưới. Mỗi lỗi phải có test bắt được (chạy thử: bỏ phần sửa thì test hỏng). Tệp < 200 dòng (tách helper sang `lib/claude-draft/` nếu cần). Cập nhật `docs/02-ky-thuat/dinh-dang-nhap-claude.md` cho khớp.

1. **NẶNG – thuốc kèm liều và chẩn đoán lọt vào Mục 5, Mục 6 (`lib/claude-draft/draft-format.js`).**
   - Mục 5, Mục 6 (gồm "(0) Ưu tiên cắt nguy cơ", "(1)–(10)") và mọi dòng `YBS kết luận:` là chỗ bác sĩ điền: chỉ giữ dòng trùng nguyên văn khung; dòng khác bỏ và đếm vào `removed` của mục đó.
   - Ở mọi mục: bỏ dòng có tên thuốc (export bộ nhận tên thuốc từ `lib/merge/bare-drug-order.js`: `COMMON_DRUG_NAMES`, `DRUG_SUFFIXES`) đi kèm số + đơn vị liều (mg, mcg, g, ml, viên, ống, gói, UI/IU). Bỏ dòng mở đầu bằng `Thuốc:`, `Điều trị:`, `Rx:`, `Dx:`, `Chẩn đoán`, `Bệnh:`, `Gợi ý <bệnh>`, `... bị <tên bệnh>` theo bộ nhận chẩn đoán đã có trong `lib/merge/pii-and-rx-guard.js` (mở rộng nếu thiếu, kèm test).
   - Test bắt buộc các câu: "Amlodipin 5 mg sáng 1 viên", "Losartan 50mg tối", "Bệnh: tăng huyết áp độ 2", "Amlodipin 5mg", "Thuốc: Amlodipin 5mg", "Điều trị: Amlodipin 5mg", "Paracetamol 500mg khi sốt", "YBS kết luận: Áp huyết cao", "Bệnh nhân bị tăng huyết áp độ 2", "Gợi ý viêm phổi", "Dx: pneumonia", "Rx: amoxicillin" → đều bị bỏ; và các dòng hợp lệ (triệu chứng, số đo, xét nghiệm "Glucose: 7,2 mmol/L", "WBC 12,4 × 10⁹/L") vẫn giữ. Thêm test: thay dòng (0) của Mục 6 bằng thuốc → `parseDraftForVietYTemplate` không còn chữ đó trong sec6.
2. **TRUNG BÌNH – dòng giống tiêu đề mục làm Word xếp nhầm mục.** Bỏ (và đếm) mọi dòng KHÔNG trùng khung mà khớp `MAJOR_SECTION_RULES` hoặc `SUB_BUCKET_RULES` của `lib/word-export/viet-y-draft-parser-helpers.js` (ví dụ "6/ Amlodipin sáng", "3/4 ngày nay đau đầu", "(b) Đề nghị" chèn vào 2(a), "PHỤ LỤC ..."). Test: sau lọc, `parseDraftForVietYTemplate` giữ đúng nội dung 2(a)/2(b)/2(c).
3. **TRUNG BÌNH – lần tự ghép kế tiếp xoá mất bản Claude đang chờ chọn (`lib/claude-draft/accept-plan.js`, `lib/auto-draft/draft-sync.js`).** Offer từ Claude phải còn tới khi bác sĩ chọn "Dùng bản mới"/"Giữ bản hiện có". Đề xuất: offer Claude mang `from: "claude"`, nhánh "ô chưa sửa" của `applyAutoDraft` không xoá offer `from === "claude"`. Không làm đổi hành vi cũ của offer AI/tự ghép (test cũ phải đạt). Test: đưa nháp Claude vào (có offers sec2a) → gọi `applyAutoDraft` thêm 2 lần (cùng nguồn và nguồn đổi) → offer vẫn còn.
4. **TRUNG BÌNH – lách bộ lọc (`draft-format.js`).**
   - Soát thêm mỗi cặp dòng liền nhau đã ghép (bỏ xuống dòng): nếu bản ghép bị chặn thì bỏ cả hai dòng (trừ dòng trùng khung). Ví dụ "Chẩn" / "đoán: viêm phổi".
   - Nhãn nguồn: mọi `[Nguồn: X]` trong chữ của Claude (trừ dòng trùng khung) đổi thành `[Nguồn: X, Claude đọc]` (nhãn xét nghiệm giữ quy tắc riêng đã có). Kiểm trước xem bộ đọc Word/khối sửa có dựa vào nhãn nào không; không được làm hỏng việc đọc lại.
   - Bỏ dòng có chữ Kirin hoặc Hy Lạp lẫn trong từ Latin (ví dụ "Kе đơn" với е Kirin), trừ ký hiệu đơn vị y khoa hợp lệ như `µ`, `°`.
5. **NHẸ – Mục 1 luôn lấy từ khung server.** Toàn bộ Mục 1 (mã ca, giới tính, tuổi, mã hồ sơ) thay bằng dòng của khung `buildDraftSkeleton(caseRecord)`; mọi dòng "Mã ca khám:" khác `caseId` ở bất kỳ đâu → 400 như cũ.
6. **NHẸ – lỗi xoá khi duyệt không được mất (`hooks/use-claude-draft.js`, `components/doctor/merge-panel.js`).** Giữ cờ "chưa xoá được khi duyệt" tới khi `remove` thành công; GET thành công không được xoá dòng lỗi này.
7. **NHẸ – `remove` khi "Bỏ" đang chạy.** Nếu `remove` được gọi lúc đang "deleting", đặt cờ "cần xoá cả ca"; khi `discard` xong (kể cả 409) thì gọi `remove`.
8. **NHẸ – sau khi đưa vào (`applied`) chuyển về chế độ `auto`** để bác sĩ thấy ô và đề xuất; tab Claude vẫn còn với "Đã đưa vào".
9. **NHẸ – `scripts/xoa-nguon-tam.mjs` in riêng từng bảng**: bảng lỗi in "Không xoá được <tên bảng>", không in "Đã xoá 0"; mã thoát khác 0 nếu có bảng lỗi.
10. **NHẸ – nháp trống có nguồn mất ghi chú 4(g).** Khi nháp đang trống, chạy `applyAutoDraft` trước rồi mới ghép Claude.
