# Giao việc T15: hết ghi đôi sự kiện `access_denied` trong nhật ký quản trị

Người giao: Claude Code. Người nhận: Antigravity. Đọc `AGENTS.md` trước (tiếng Việt, một việc nhỏ, không thêm thư viện, file < 200 dòng).
Bạn KHÔNG được commit, push hay chạy lệnh ngoài danh sách cho phép trong prompt. Chỉ sửa file và chạy `npm run lint`, `npm test`, `npm run build`.

## 1. Vấn đề
Mỗi lần bác sĩ mở trang `/admin`, nhật ký ghi 2 dòng `access_denied` cách nhau vài mili giây (Next.js render trang `app/admin/page.js` hai lần). `recordAdminAuditEvent` ở `lib/admin/audit-memory.js` được gọi hai lần với cùng nội dung, nên cả bộ đệm RAM lẫn bảng `admin_audit_log` đều có bản ghi đôi.

## 2. Cách sửa đã chốt (làm theo)
Trong `lib/admin/audit-memory.js`, thêm chống trùng ngắn hạn trong `recordAdminAuditEvent`:
- Khóa nhận diện: `action` + `actorEmail` + `targetLabel` + `detail` (sau khi đã làm sạch chuỗi, đúng như dữ liệu được lưu).
- Nếu cùng khóa đã được ghi trong vòng 3 giây (hằng số `AUDIT_DEDUPE_WINDOW_MS = 3000`, đặt tên rõ và có comment tiếng Việt) thì KHÔNG đẩy thêm vào bộ đệm, KHÔNG gọi persister, và trả về entry đã ghi trước đó.
- Lưu mốc thời gian theo khóa trong một `Map` trên `globalThis` (giống cách file này đang dùng `globalThis`), dọn các khóa quá hạn mỗi lần ghi để không phình bộ nhớ.
- `clearAdminAuditEventsForTest()` phải xóa luôn `Map` này.
- Chữ ký hàm và kiểu trả về của `recordAdminAuditEvent` giữ nguyên. Các test hiện có phải vẫn xanh (nếu test cũ ghi hai sự kiện giống hệt nhau liên tiếp và mong đợi 2 bản ghi, sửa test đó bằng cách thêm tham số `createdAt` khác nhau hoặc nội dung khác nhau, và nêu rõ trong báo cáo).
- Đưa logic chống trùng vào hàm riêng nhỏ trong cùng file; `audit-memory.js` đang 130 dòng, không được vượt 200.

## 3. Test bắt buộc (thêm vào `test/admin-audit-db.test.js` hoặc file test mới, deps giả, không chạm DB)
- Ghi hai lần liên tiếp cùng nội dung: chỉ 1 bản ghi trong `listAdminAuditEvents()`, persister chỉ được gọi 1 lần, cả hai lần gọi trả cùng `id`.
- Cùng `action` nhưng khác `actorEmail` hoặc khác `targetLabel` hoặc khác `detail`: ghi đủ 2 bản ghi.
- Sau khi hết cửa sổ 3 giây: ghi lại được bản ghi mới (dùng cách giả lập thời gian đơn giản, ví dụ cho hàm nhận tham số `now` tùy chọn hoặc dùng mốc thời gian có thể tiêm vào; không dùng `setTimeout` dài).
- Sau `clearAdminAuditEventsForTest()`, ghi lại cùng nội dung được ngay.

## 4. Tiêu chí nghiệm thu
1. `npm run lint` sạch (không cảnh báo), `npm test` xanh, `npm run build` đạt.
2. Không file nào vượt 200 dòng; không thêm thư viện; comment tiếng Việt.
3. Không sửa `app/admin/page.js`, giao diện, schema hay database.
4. Báo cáo cuối nêu rõ: file đã sửa, kết quả lint/test/build, test cũ nào phải chỉnh (nếu có).
