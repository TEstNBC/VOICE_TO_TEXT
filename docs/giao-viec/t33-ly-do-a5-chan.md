# T33: cho bác sĩ biết vì sao A5 chặn bản nháp

Đọc `AGENTS.md`, `lib/agents/agent-a5-safety.js`, `lib/agents/orchestrator.js`, `lib/agents/agent-run-service.js`, `lib/agents/agent-run-view.js`, `components/doctor/agent-run-steps.js`. Hiện khi A5 chặn, giao diện chỉ ghi "Bị chặn", không nói lý do.

- Đưa `issueCodes` của A5 (chỉ mã, KHÔNG kèm nội dung nháp hay đoạn văn bản khám) qua orchestrator → service → phản hồi API.
- `agent-run-view.js`: đổi mã sang tiếng Việt: `PII_FOUND` = "Có thông tin định danh (tên, số điện thoại...)", `RX_OR_DIAGNOSIS` = "Có chẩn đoán hoặc kê đơn", `UNSOURCED_CLAIM` = "Có ý không có trong nguồn", `OTHER` và mã lạ (kể cả `A5_UNPARSEABLE`) = "Không soát được, hãy thử lại". Chỉ hiển thị chuỗi từ bảng này, không bao giờ hiển thị mã hay chuỗi do model trả về.
- `agent-run-steps.js`: hiện lý do dưới bước A5 bị chặn, dùng được ở màn 360px.
- Metadata ghi DB (`run-recorder`) không đổi. Kiểm tra `lib/agents/contracts.js` để không phá hợp đồng.
- Test mới `test/agent-a5-ly-do.test.js`. Không sửa test cũ trừ khi hợp đồng thay đổi hợp lý, và báo rõ.
- Không thêm thư viện, mỗi file < 200 dòng.

Chạy `npm run lint` và `npm test`. Lưu ý: đây là git worktree nên 1 test "Tệp lạ không được nằm ở gốc dự án: .git" đỏ và `npm run build` không chạy được (node_modules là junction); đó là bình thường, không sửa.

## Quan trọng (ghi đè mọi dặn dò về lệnh)
KHÔNG chạy bất kỳ lệnh shell nào (kể cả git, npm, ls, cat). Lệnh ngoài danh sách làm cả lượt bị hủy. Chỉ dùng công cụ đọc, tìm, sửa file. Người review sẽ tự chạy lint và test.
