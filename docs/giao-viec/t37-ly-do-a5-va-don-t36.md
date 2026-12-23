# T37: hiện lý do A5 chặn + dọn 4 mục nhẹ của T36

## Lỗi chính (có sẵn trên main)
Server trả `agentRun.issueCodes` khi A5 chặn (lib/agents/agent-run-response.js), nhưng client `sanitizeAgentRun` (hooks/use-merge-draft.js) bỏ mất trường này, nên `describeIssueCodes` (lib/agents/agent-run-view.js) luôn ra "Không soát được, hãy thử lại".
Sửa: giữ `issueCodes` ở client — chỉ khi `status === "blocked"`, chỉ chuỗi khớp `/^[A-Za-z0-9_.-]{1,60}$/`, tối đa 10. Đặt trong `withCompareWarnings` (lib/agents/agent-run-request.js, có thể đổi tên thành `withExtraRunFields` và sửa nơi gọi) vì test `test/agent-run-ui-edge.test.js` khoá đúng 7 trường của sanitizeAgentRun. Test: blocked + PII_FOUND → giao diện ra lý do "Có thông tin định danh..."; status ok thì không giữ issueCodes; mã lạ bị lọc.

## Dọn T36 (theo soát lần 2)
1. Gỡ toàn bộ `labFileCount` / `approvedHasMoreFiles` / `getFileCount` (mỗi ca chỉ giữ 1 tệp phiếu nên vô dụng): doctor-workspace.js, agent-run-request.js, use-lab-ocr.js, agent-run-form.js, reread-runner.js, reread-compare.js và test liên quan.
2. Ảnh viết tay cũ so với chữ tệp khác: hook use-handwriting-ocr ghi lại danh sách tệp (tên+cỡ) ở lần đọc thành công gần nhất; `getFirstFile()` trả null nếu danh sách tệp hiện tại khác danh sách lúc đọc. Server (reread-runner): nếu handwritingText có tiêu đề `=== Tệp n ===` mà không có phần Tệp 1 thì gắn cảnh báo "Chưa đối chiếu được: văn bản duyệt không có phần của tệp 1." thay vì im lặng.
3. `7.45` và `7.450` phải coi là bằng nhau: chỉ coi dạng `a.bbb` là hàng nghìn khi phần sau là `000` hoặc có từ 2 nhóm trở lên (`1.250.000`); còn lại là số thập phân (bỏ 0 cuối).
4. Client không gửi ảnh viết tay khi handwritingText rỗng, không gửi phiếu XN khi labItems rỗng.
(Không làm: durationMs tính cả phần chờ đối chiếu — giữ durationMs là thời gian chuỗi.)

## Phân việc
- Agent X (client): lib/agents/agent-run-request.js, hooks/use-merge-draft.js (chỉ nếu đổi tên hàm), hooks/use-handwriting-ocr.js, hooks/use-lab-ocr.js, components/doctor/doctor-workspace.js, test/agent-run-doi-chieu-client.test.js, test mới test/agent-run-ly-do-a5-client.test.js. Mục: lỗi chính, 1 (phần client), 2 (phần hook), 4.
- Agent Y (server): lib/agents/agent-run-form.js, lib/agents/reread-runner.js, lib/agents/reread-compare.js, test/reread-compare.test.js, test/agent-a2-a3-doi-chieu.test.js. Mục: 1 (phần server), 2 (phần server), 3.

## Chung
Không đọc .env*, không commit. File < 200 dòng. Không console.*, không process.env ở hooks/components. Comment tiếng Việt.
