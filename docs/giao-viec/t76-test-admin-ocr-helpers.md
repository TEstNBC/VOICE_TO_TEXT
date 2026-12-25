# T76: test cho helper admin và helper đọc chữ (chỉ thêm test, không đổi code)

## Vấn đề
Các hàm thuần sau chưa có test trực tiếp. Hai nhóm đều liên quan bảo mật (không lộ token/IP/khóa API).

## Nhóm A: `test/admin-helpers.test.js` (tệp mới, dưới 190 dòng)
Kiểm `lib/admin/admin-service-helpers.js` và `lib/admin/audit-memory-helpers.js`:
- `toIsoTimestamp`: Date hợp lệ, chuỗi ngày hợp lệ → ISO; Date sai, chuỗi sai, null, số → `null`.
- `toSafeUserDto`: chỉ trả đúng các trường id, name, email, role, roleLabel, emailVerified, createdAt, activeSessionCount, isCurrentUser. Hàng đầu vào có thêm `password`, `token`, `accountId` thì kết quả KHÔNG có các khóa đó (kiểm `Object.keys` đúng bộ 9 khóa). Vai trò lạ hoặc thiếu → "doctor". `isCurrentUser` đúng/sai theo actorId; `activeSessionCount` không phải số hữu hạn → 0. Đầu vào `undefined` không ném lỗi.
- `toSafeSessionLog`: kết quả KHÔNG chứa `token`, IP đầy đủ ("203.0.113.9" phải thành "203.0.113.*"), chuỗi `sess_` + id; phiên còn hạn → tone "ok", hết hạn → "info"; thiếu chủ tài khoản → "Tài khoản nội bộ"; thiếu createdAt → dùng `nowMs`.
- `sanitizeAuditText`: bỏ ký tự điều khiển (\n, \u0000), cắt trắng, cắt đúng `maxLength` (mặc định 160), không phải chuỗi → "".
- `normalizeTimestamp`: Date/chuỗi hợp lệ → ISO; sai → ISO của `fallbackMs`.
- `resolveAuditTimeMs`: `now` hữu hạn thắng; rồi Date; rồi chuỗi; còn lại gần `Date.now()`.
- `buildAuditDedupeKey`: cùng 4 trường → cùng khóa; đổi 1 trường → khác; không bị nhập nhằng ("a","b|c" khác "a|b","c" vì dùng JSON).
(`maskIpAddress`, `summarizeUserAgent` đã có test ở `test/admin-security.test.js`, không lặp.)

## Nhóm B: `test/ocr-helpers.test.js` (tệp mới, dưới 190 dòng)
Kiểm `lib/ocr/providers/shared.js`, `lib/ocr/uncertain-known-labels.js`, `lib/ocr/uncertain-label.js`:
- `readProviderApiKey`: khóa có → `{ok:true, apiKey}` đã cắt khoảng trắng; thiếu, rỗng, toàn khoảng trắng, không phải chuỗi, `env` undefined → `{ok:false, status:503}` và thông điệp KHÔNG chứa tên biến môi trường lẫn giá trị khóa.
- `ocrUpstreamError`: status 502, thông điệp cố định, không có chi tiết upstream.
- `isKnownMetric` / `isKnownLabel`: nhãn đã biết ("HA T", "SpO2", "BMI", "Nhịp tim", "Phế (Phổi)") → true; chữ lạ giống tên người ("Nguyễn Văn A", "chị Lan") → false; chuỗi rỗng → false. Đọc mã nguồn để chọn mẫu đúng, đừng đoán.
- `nearestLabel`: "HA T: 120/80, mạch: [84?]" ra nhãn có chủ ("HA T · mạch"); nhãn lạ ("Nguyễn Văn A: 5") → ""; không có dấu ":" → "".

## Ràng buộc (theo AGENTS.md)
- Chỉ dữ liệu giả. Không sửa code sản phẩm. Không thêm thư viện. Dùng `node:test` và `node:assert/strict`, comment tiếng Việt.
- Chỉ tạo 2 tệp test trên, không sửa tệp nào khác. Mỗi tệp dưới 190 dòng.
- Không chạy lệnh ghi đĩa ngoài tệp test; không `console.*`.

## Tiêu chí nghiệm thu
- `node --test test/admin-helpers.test.js test/ocr-helpers.test.js` đạt.
- `npm run lint`, `npm test`, `npm run build` đạt (test `project-layout-rules` lỗi `.git` trong worktree là bình thường).
- Tự gây lỗi cố ý (ví dụ thêm `token` vào DTO, cho `readProviderApiKey` trả tên biến) thì test phải đỏ.
