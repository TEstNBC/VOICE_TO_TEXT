# T36: sửa sau soát

## Agent S — server (agent-set.js, agent-run-service.js, mock-agents.js, agent-run-response.js, test/agent-a2-a3-doi-chieu.test.js; tách file mới `lib/agents/reread-runner.js` nếu cần)
1. (NẶNG) Đối chiếu KHÔNG được ăn vào ngân sách 60s của chuỗi:
   - A2/A3 trong chuỗi trở lại chuyển tiếp tức thì như trên main (không gọi OCR trong orchestrator).
   - Ở agent-run-service: khi có ảnh, bắt đầu một promise đối chiếu (gọi recognizeHandwriting/readLabSheet + hàm so) SONG SONG ngay trước khi gọi runChain. Sau khi chuỗi xong (ok/blocked/lỗi), chờ promise đó tối đa thêm phần còn lại của 27s tính từ lúc bắt đầu đối chiếu (đã có AbortController thì dùng). Quá hạn → cảnh báo "Đọc lại ảnh quá thời gian, chưa đối chiếu được." Rồi gắn compareWarnings vào step A2/A3 như hiện tại.
   - Lỗi/timeout đối chiếu không bao giờ đổi status chuỗi hay bản nháp.
   - Test: chuỗi chậm sát trần + đối chiếu 27s vẫn không timeout vì đối chiếu (dùng fake timers hoặc thời gian thu nhỏ qua tham số); đối chiếu lỗi → chuỗi vẫn ok.
2. Nhiều tệp: client sẽ gửi thêm field `labFileCount` (số tệp phiếu xét nghiệm bác sĩ đã đọc). handwritingText có tiêu đề `=== Tệp n ===` khi nhiều tệp (xem lib/ocr/read-files-client.js): chỉ lấy phần của Tệp 1 (giữa tiêu đề Tệp 1 và Tệp 2) để so; không có tiêu đề thì dùng nguyên văn. Với phiếu XN: nếu `labFileCount > 1` thì truyền `{ approvedHasMoreFiles: true }` cho compareLabItems (Agent C thêm option này: bỏ chiều "duyệt có, ảnh không thấy").
3. A2 bỏ qua đối chiếu khi labItems rỗng (giống A3 khi văn bản rỗng): không gọi model, không có field.
4. Xoá `createMockAgents` và test của nó (chế độ giả sẽ làm ở việc riêng). Xoá nhánh chết `?? step.compareWarnings` trong agent-run-response.js nếu không còn dùng.

## Agent C — so sánh + client (lib/agents/reread-compare.js, test/reread-compare.test.js, lib/agents/agent-run-request.js, components/doctor/doctor-workspace.js, hooks/use-lab-ocr.js chỉ để xuất số tệp, test/agent-run-doi-chieu-client.test.js)
1. reread-compare: chuẩn hoá số `37,0` = `37.0` = `37` (bỏ số 0 cuối phần thập phân và dấu chấm thừa) trước khi so; áp cho cả hai hàm. Bỏ mọi dòng `=== Tệp n ===` khỏi số được so (để số "1", "2" của tiêu đề không thành cảnh báo). `compareLabItems(approved, reread, { approvedHasMoreFiles = false } = {})`: khi true, bỏ chiều "duyệt có, ảnh không thấy".
2. Client gửi thêm field `labFileCount` (số tệp phiếu XN của ca, 0 nếu không) trong FormData. use-lab-ocr xuất getter `getFileCount()` nếu chưa có.
3. agent-run-request: bỏ nhánh đọc `agentRun.compareWarnings` (server chỉ trả trên step). Giữ đọc trên step.
4. Test cho mọi điểm trên.

## Chung
Không đọc .env*, không commit. File < 200 dòng. Không console.*, comment tiếng Việt.
