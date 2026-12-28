# T90: ghi âm Live không treo ở "Đang kết nối..." và huỷ được

Nguồn: báo cáo soát repo ngày 25/12/2026 (mục 2.2). Chỉ dữ liệu giả, không lưu âm thanh.

## Lỗi
- `lib/soniox/live-client.js` (~dòng 120) `await navigator.mediaDevices.getUserMedia({ audio: true })` không có hạn: bác sĩ bỏ qua hộp xin quyền micro thì treo mãi.
- (~dòng 135) mở WebSocket nhưng không có hạn cho trạng thái CONNECTING.
- `hooks/use-soniox-recorder.js` (~dòng 110-165) giữ phase `"connecting"`, `stopRecording` chỉ xử lý `recording`; `components/doctor/speech-source.js` khoá nút chính khi đang kết nối, không có nút huỷ.

## Việc
1. Hạn 15 giây cho `getUserMedia` và cho WebSocket CONNECTING (hằng số đặt tên rõ, cho phép test truyền hạn ngắn). Hết hạn → kết thúc phiên với câu tiếng Việt thân thiện ("Chưa kết nối được micro/máy chủ ghi âm. Hãy kiểm tra quyền micro rồi thử lại."), dọn sạch track micro và socket như nhánh lỗi hiện có. Nếu quyền micro được cấp SAU khi đã hết hạn/huỷ thì phải dừng ngay các track vừa nhận (không để micro bật ngầm).
2. Cho huỷ khi đang kết nối: thêm hàm huỷ (hoặc cho `stopRecording`/`abortRecording` xử lý phase `connecting`), và nút "Huỷ kết nối" trong `speech-source.js` hiện khi đang kết nối (cao ≥ 44px, `min-h-11`, dùng được ở 360px). Huỷ thì về trạng thái sẵn sàng, không báo lỗi đỏ.
3. Không đổi hành vi khi kết nối thành công, khi đang ghi, khi dừng bình thường, và không gửi/lưu âm thanh ở đâu khác.
4. Test (`test/`): giả `navigator.mediaDevices` và `WebSocket` để kiểm: hết hạn getUserMedia → báo lỗi + không treo; quyền đến muộn sau khi hết hạn → track bị stop; socket CONNECTING quá hạn → đóng socket + dừng track; huỷ khi đang kết nối → dọn sạch, phase về sẵn sàng; luồng thành công không đổi. Kiểm tĩnh nút "Huỷ kết nối" có `min-h-11`.

## Luật
Đọc `AGENTS.md`. Đọc `node_modules/next/dist/docs/` nếu đụng API Next. Không thêm thư viện, không đọc `.env*`, tệp < 200 dòng (tách helper nếu cần), comment tiếng Việt ở chỗ quan trọng, không `console.*` trong app/components/hooks/lib, không `process.env` trong components/hooks.
