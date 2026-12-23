# T36 (T29 nhóm 5d): A2/A3 đọc lại ảnh để ĐỐI CHIẾU

## Quyết định đã chốt (người dùng chọn "Chỉ đối chiếu, không ghi đè")
- Văn bản bác sĩ đã duyệt (handwritingText, labItems) vẫn là nguồn đưa vào A4, KHÔNG bị thay.
- A2/A3 đọc lại ảnh chỉ để so; khác nhau thì sinh `compareWarnings` (mảng chuỗi ≤ 20 mục, mỗi mục ≤ 200 ký tự) hiện trong bảng bước.
- Dùng lại `recognizeHandwriting` (lib/ocr/ocr-service.js) và `readLabSheet` (lib/labs/lab-service.js): đã có kiểm quyền ca qua getCaseForUser, kiểm magic bytes, chế độ DEMO_MODE. Không viết đường gọi model mới.
- Chỉ gửi ẢNH ĐẦU TIÊN mỗi loại: 1 ảnh viết tay + 1 tệp phiếu xét nghiệm. Không có ảnh → hành vi y như hiện tại (JSON), A2/A3 chuyển tiếp như cũ, không có compareWarnings.
- Không lưu ảnh, không log nội dung; compareWarnings KHÔNG được ghi vào agent_run/agent_step (run-recorder giữ nguyên chỉ metadata).

## Agent 1 — hàm so sánh thuần (file mới `lib/agents/reread-compare.js`, test mới `test/reread-compare.test.js`)
Xuất đúng 2 hàm:
- `compareHandwriting(approvedText, rereadText)` → `string[]`: so các SỐ (kể cả thập phân, dạng a/b như 126/78). Số có trong ảnh mà không có trong văn bản duyệt → `"Ảnh có số <x> (gần “<≤3 từ trước>”), văn bản duyệt không có"`. Số có trong văn bản duyệt mà ảnh không có → `"Văn bản duyệt có số <x>, ảnh đọc lại không thấy"`. Bỏ qua `[mờ?]`-style marker. Chuẩn hoá `,`→`.`. Tối đa 20 mục; rỗng nếu một trong hai bên rỗng.
- `compareLabItems(approvedItems, rereadItems)` → `string[]`: ghép theo tên (bỏ dấu, chữ thường, bỏ khoảng trắng). Cùng tên khác value → `"<tên>: duyệt <a>, ảnh <b>"`. Có trong ảnh mà không có trong duyệt → `"<tên>: ảnh có (<b>), văn bản duyệt không có"`. Ngược lại → `"<tên>: duyệt có (<a>), ảnh không thấy"`. Tối đa 20.
- Mỗi chuỗi cắt ≤ 200 ký tự. Không import gì ngoài node chuẩn. Test đủ các nhánh, chuỗi rỗng, giới hạn 20, 100000 ký tự < 1 giây.

## Agent 2 — server (contracts.js, agent-set.js, agent-run-service.js, app/api/agent-runs/route.js, mock-agents.js, test mới `test/agent-a2-a3-doi-chieu.test.js`)
1. contracts: A2 và A3 output thêm field `compareWarnings` optional, array max 20, item string max 200.
2. route: nếu Content-Type là multipart/form-data: dùng `readBoundedMultipartFormData` (lib/ocr/request-validator.js) với maxBytes 11MB; đọc field `payload` (chuỗi JSON, ≤128KB, parse như body JSON cũ), file `handwritingImage`, file `labFile`, `redactedConfirmed`. Kiểm header/CSRF như cũ (validateMergeRequestHeaders hiện chỉ cho JSON: mở rộng cho multipart mà vẫn chặn CSRF). JSON thì như cũ.
   - Nếu `readBoundedMultipartFormData` chỉ lấy 1 file theo `fileField`, viết hàm đọc riêng trong file mới `lib/agents/agent-run-form.js` (dùng lại logic giới hạn).
3. agent-run-service: nhận thêm `files: { handwritingImage, labFile, redactedConfirmed }` (optional) và chuyển cho createAgentSet.
4. agent-set: A3 khi có handwritingImage: gọi `recognizeHandwriting({ user, caseId, file, redactedConfirmed, env, fetchImpl })`; status 200 → `compareWarnings = compareHandwriting(handwritingText, body.text)`; lỗi → `compareWarnings: ["Không đọc lại được ảnh viết tay để đối chiếu."]` (không làm hỏng chuỗi). Luôn trả `handwritingText` đã duyệt. A2 tương tự với `readLabSheet` + `compareLabItems(labItems, body.items)`. Import 2 hàm từ `./reread-compare.js` (Agent 1 viết, chữ ký như trên).
5. agent-run-service `sanitizeAgentRunForResponse`: step A2/A3 được giữ `compareWarnings` (lọc: chỉ chuỗi, ≤200, ≤20). Kiểm orchestrator có giữ output A2/A3 vào steps không; nếu không, thêm cách đưa compareWarnings ra kết quả (vd `result.compareWarnings = { A2: [...], A3: [...] }`) — chọn cách ít sửa nhất, ghi rõ trong báo cáo.
6. mock-agents (chế độ giả): khi có file thì A2/A3 trả 1 cảnh báo mẫu cố định, để thử giao diện không tốn tiền.
7. Test: không ảnh → như cũ; có ảnh + DEMO_MODE → có compareWarnings; lỗi đọc ảnh → cảnh báo, chuỗi vẫn chạy; handwritingText đưa vào A4 là bản duyệt; run-recorder không nhận compareWarnings; CSRF multipart bị chặn.

## Agent 3 — client (hooks/use-merge-draft.js, components/doctor/doctor-workspace.js, components/doctor/agent-run-steps.js, hooks/use-handwriting-ocr.js và hooks/use-lab-ocr.js chỉ để xuất getter file)
1. use-handwriting-ocr / use-lab-ocr: xuất `getFirstFile()` (File đầu tiên của ca hiện tại hoặc null) và `isRedactedConfirmed()`. Không đổi hành vi khác.
2. doctor-workspace: truyền getter vào agentChain (useMergeDraft endpoint /api/agent-runs).
3. use-merge-draft: chỉ khi endpoint là /api/agent-runs VÀ có ít nhất 1 file VÀ đã xác nhận che thông tin → gửi FormData: `payload` = JSON cũ (chuỗi), `handwritingImage`, `labFile`, `redactedConfirmed: "true"`; KHÔNG đặt header Content-Type (để trình duyệt tự gắn boundary). Ngược lại gửi JSON như cũ. sanitizeAgentRun giữ `compareWarnings` của step A2/A3 (chỉ chuỗi, ≤200, ≤20) hoặc `agentRun.compareWarnings` nếu server trả dạng đó — hỗ trợ cả hai.
4. agent-run-steps: dưới dòng A2/A3 hiện "Đối chiếu ảnh:" + danh sách cảnh báo (màu cảnh báo, chữ nhỏ, xuống dòng được ở 360px); không có cảnh báo mà đã đối chiếu thì không hiện gì thêm.
5. Test (file mới `test/agent-run-doi-chieu-client.test.js`): sanitize giữ/lọc compareWarnings; logic chọn FormData/JSON (tách thành hàm thuần trong use-merge-draft hoặc file mới `lib/agents/agent-run-request.js` để test được).

## Chung
Mỗi file < 200 dòng (tách file nếu cần). Không thêm thư viện, không console.*, không process.env ở components/hooks. Comment tiếng Việt chỗ quan trọng.
