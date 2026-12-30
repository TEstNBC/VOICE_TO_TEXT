# Đề xuất thiết kế: AI hỏi bệnh khi bệnh nhân ngồi chờ (T122)

Trạng thái: ĐỀ XUẤT, chờ duyệt. Chưa viết mã. Mẫu giao diện bấm thử được: `docs/06-design/ai-hoi-benh-mau-giao-dien.html` (dữ liệu giả, không ghi âm thật, mở bằng trình duyệt, nên thử ở màn hình 360px).

## 1. Bối cảnh
Việc của IT: làm AI hỏi bệnh theo bộ câu hỏi có sẵn lúc bệnh nhân ngồi chờ, rồi chuyển kết quả cho bác sĩ. Đã có bản demo "Hỏi bệnh bằng giọng nói" (artifact claude.ai) làm mẫu. Đề xuất này giữ ý tưởng của demo và làm lại để mượt, không trễ, và có dữ liệu lưu lại.

## 2. Demo hiện có làm gì (đọc từ chữ hiển thị của trang)
Lưu ý: chỉ đọc được chữ hiển thị, KHÔNG đọc được mã nguồn demo. Phần "vì sao trễ" dưới đây là giả thuyết, cần kiểm khi có mã nguồn hoặc đo thật.
- Nhân viên điền mã bệnh nhân, chọn đọc to, chọn giọng, chọn "tự mở micro sau câu hỏi và tự chuyển câu khi nói xong", bấm Bắt đầu rồi đưa máy cho bệnh nhân.
- Máy đọc câu hỏi, mở micro, bệnh nhân nói. Mỗi câu có Nói lại, Nghe lại, Bỏ qua, "Đúng rồi, tiếp tục". Có thêm phần Vọng (soi gương xem lưỡi, mắt, da).
- Cuối buổi: y sĩ xem lại, sửa ô, tải phiếu Word. Giọng nói chuyển chữ bằng dịch vụ của trình duyệt (chỉ Chrome/Edge trên máy tính), Claude viết phiếu.

### Vì sao demo dễ bị trễ (giả thuyết)
1. Làm tuần tự: đọc hết câu hỏi rồi mới mở micro, nói xong rồi mới chuyển.
2. Chốt câu bằng chờ im lặng và chờ kết quả cuối của dịch vụ giọng nói trình duyệt.
3. Mỗi câu thêm một bước xác nhận bấm tay.
4. Mở và đóng micro hoặc kết nối lại ở mỗi câu.
5. Chờ AI viết phiếu ngay trước mặt người dùng.

## 3. Mục tiêu và không phải mục tiêu
Mục tiêu:
- Chuyển câu gần như tức thì (dưới 0,3 giây sau khi bệnh nhân chọn đáp án hoặc nói xong).
- Dùng được trên điện thoại và máy tính bảng, màn hình 360px, ngón tay bấm một lần.
- Lưu lại đầy đủ câu trả lời: đáp án đã chọn trên màn hình VÀ chữ bệnh nhân nói (sau khi chuyển chữ), để bác sĩ xem lại và AI soạn nháp từ đó.
- Dùng được cho bệnh nhân lớn tuổi: chữ to, ít bước, luôn có đường lui (Câu trước, Nhập tay, Bỏ qua).
Không phải mục tiêu:
- Không chẩn đoán, không kê đơn, không gợi ý thuốc (luật dự án). Chỉ ghi lại điều bệnh nhân khai.
- Không lưu file âm thanh (xem mục 5).
- Chưa đọc máy đo huyết áp (việc khác, chờ phiếu khảo sát).

## 4. Thiết kế giao diện (xem file mẫu)
Ba màn:
1. **Chuẩn bị (nhân viên)**: mã ca (không tên bệnh nhân), bật/tắt đọc to, ô đồng ý ghi lại câu trả lời, nút Bắt đầu hỏi.
2. **Hỏi (bệnh nhân)**:
   - Thanh tiến độ, số câu "2/4", nút Câu trước và Kết thúc.
   - Thẻ câu hỏi chữ lớn; đáp án là nút lớn cao tối thiểu 56px. Bấm một lần là đáp án sáng lên rồi sang câu kế sau 150 ms, không có bước xác nhận.
   - Ô chữ hiện bệnh nhân đang nói theo thời gian thực. Nói xong (im lặng khoảng 1,2 giây) tự sang câu kế.
   - Chấm xanh nhấp nháy báo micro đang mở; micro mở một lần cho cả buổi, không đóng mở mỗi câu.
   - Nút Nhập tay và Bỏ qua luôn thấy.
3. **Xem lại (bác sĩ hoặc nhân viên)**: mỗi câu một thẻ gồm đáp án đã chọn và ô chữ bệnh nhân nói, sửa trực tiếp. Có cảnh báo "máy có thể nghe nhầm tên thuốc và số". Nút Gửi vào ca.
Giao diện theo màu và font dự án (`app/globals.css`), mọi nút bấm được bằng ngón tay (≥ 48px).

## 5. Dữ liệu cần lưu và luật dự án
Yêu cầu: lưu lại những gì bệnh nhân trả lời (nói bằng mic và chọn đáp án trên màn hình).

Mỗi câu trả lời lưu: mã câu hỏi, mã đáp án đã chọn (nếu có), chữ bệnh nhân nói (nếu có), cách trả lời (chọn / nói / nhập tay / bỏ qua), có bị sửa sau đó không, thời điểm.

Quyết định then chốt, cần bạn duyệt:
- **KHÔNG lưu âm thanh**, chỉ lưu CHỮ đã chuyển từ lời nói. Đúng luật hiện hành ("Không lưu file âm thanh"). "Thu mic" trong đề xuất này nghĩa là thu lời nói thành chữ. Nếu thật sự cần giữ file âm thanh gốc thì phải đổi luật và có pháp lý duyệt (không đề xuất).
- **Nơi lưu**: thêm loại nguồn mới `hoi_benh` vào kho tạm `case_source_temp` (đang có `loi_thoai`, `ghi_chu`, `phieu_xn`). Kho này đã mã hóa AES-256-GCM, hết hạn tối đa 72 giờ, tự xóa, xóa ngay khi bác sĩ duyệt, không vào bản sao lưu. Mỗi ca một dòng JSON. Cần: sửa ràng buộc `kind`, thêm mime JSON, migration.
- Đây là mở rộng Ngoại lệ 2 trong `AGENTS.md`. Cần bạn đồng ý, rồi mới sửa `AGENTS.md`. Trước khi người phụ trách pháp lý duyệt, CHỈ chạy bằng dữ liệu giả.
- Bệnh nhân có thể vô tình nói tên hoặc số điện thoại. Khi đưa chữ cho AI, áp bộ che thông tin cá nhân sẵn có (`lib/merge/pii-and-rx-guard.js`).
- Ô đồng ý ở màn Chuẩn bị là mẫu; nội dung đồng ý do pháp lý quyết.
- Trong lúc hỏi, câu trả lời giữ trong bộ nhớ của trang (mất khi đóng tab), không ghi vào ổ đĩa của trình duyệt.

## 6. Cách làm cho không trễ
1. Xin khóa tạm Soniox và mở kết nối WebSocket ngay khi vào màn Chuẩn bị, giữ MỘT phiên cho cả buổi (tận dụng `/api/soniox-key` và `lib/soniox/` đã có). Cần kiểm tài liệu Soniox về thời gian tối đa một phiên; nếu có giới hạn thì mở sẵn phiên kế tiếp ở ranh giới câu.
2. Nạp sẵn toàn bộ bộ câu hỏi một lần; giữa các câu không gọi mạng.
3. Chuyển câu bằng chữ cuối cùng đã ổn định + im lặng ~1,2 giây (chỉnh được), không chờ bước xác nhận.
4. Đọc câu hỏi bằng giọng có sẵn của trình duyệt (`speechSynthesis`, không mạng, không phí). Hiện câu và bắt đầu đọc cùng lúc; micro vẫn nghe, bệnh nhân nói chen thì dừng đọc. Nếu loa dội vào micro gây nhiễu thì chuyển sang chế độ "đọc xong mới mở micro" hoặc dùng tai nghe.
5. Lưu về máy chủ từng câu ở nền khi vừa xong câu, có hàng đợi thử lại; không chặn giao diện.
6. AI soạn nháp chạy SAU khi kết thúc, ở nền, bằng nhà cung cấp đã bật (T116: `fpt-llm`, `openai-compatible`, `gemini`, `claude`; không dùng API trả phí). Bác sĩ xem được câu trả lời thô ngay, không chờ AI.
7. Đo và đặt ngân sách: bấm đáp án đến câu kế ≤ 0,3 giây; nói xong đến câu kế ≈ 1,2–1,5 giây.

## 7. Bộ câu hỏi
Dữ liệu dạng tệp trong mã, mỗi câu: `id`, nhóm, nội dung, kiểu (`chon_mot` / `chon_nhieu` / `noi_tu_do` / `so`), danh sách đáp án (`id`, nhãn), bắt buộc hay không, điều kiện hiện (ví dụ chỉ hỏi dị ứng chi tiết khi chọn "Có"). Phần Vọng (soi gương) là nhóm tùy chọn. Cần phòng khám cung cấp bộ câu hỏi thật (bản trống hoặc dữ liệu giả).

## 8. Đưa kết quả cho bác sĩ
Bác sĩ chọn ca, thấy mục "Hỏi bệnh trước khám" đã điền sẵn; xem, sửa, rồi bấm Gửi vào ca. Nội dung vào hộp nguồn của ca (cùng cơ chế `loi_thoai`) để soạn nháp HSBA theo luồng hiện có, mọi dòng vẫn kèm nhãn nguồn. Quyền: bác sĩ chỉ xem ca của mình (`getCaseForUser`).

## 9. Các bước làm (mỗi bước một PR nhỏ)
- P0: bạn duyệt đề xuất và các quyết định ở mục 10.
- P1: trang hỏi bệnh dùng dữ liệu giả, chưa lưu server (mô phỏng như file mẫu, nhưng dùng Soniox thật).
- P2: lưu kho tạm loại `hoi_benh` + màn Xem lại.
- P3: gửi vào ca + AI soạn nháp ở nền.
- P4: phần Vọng, nhập tay, đo độ trễ, tinh chỉnh.

## 10. Cần bạn quyết
1. Đồng ý lưu CHỮ, không lưu âm thanh? (đề xuất: đồng ý)
2. Đồng ý mở rộng Ngoại lệ 2 sang loại `hoi_benh`, chỉ dữ liệu giả cho tới khi pháp lý duyệt?
3. Bộ câu hỏi thật của phòng khám (tệp hoặc ảnh).
4. Bệnh nhân dùng thiết bị nào (điện thoại, máy tính bảng, máy cố định) và có tai nghe không.
5. Nhân viên ngồi cạnh hay để bệnh nhân tự dùng.
6. Người phụ trách pháp lý để duyệt nội dung đồng ý và việc dùng dữ liệu thật.

## 11. Rủi ro
Micro chỉ chạy trên HTTPS hoặc localhost; ồn phòng chờ; loa dội vào micro; Safari trên iPad cần thử riêng; phiên Soniox dài; nhận dạng sai tên thuốc, nên bắt buộc có bước xem lại trước khi dùng.
