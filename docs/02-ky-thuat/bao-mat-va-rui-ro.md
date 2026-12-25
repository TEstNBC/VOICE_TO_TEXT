# Trợ lý bác sĩ – Lưu ý khi chạy dự án

Dự án: Trợ lý bác sĩ, Phòng khám Việt Y.
Cập nhật: 25/12/2026. Giá và quy định xem ngày 14–15/12/2026, cần kiểm tra lại trước khi thanh toán.

## 1. Quyết định đã chốt

| Phần | Đã chọn | Không dùng |
| --- | --- | --- |
| Phương án | B: web app full-stack | A: WordPress + WPCode |
| Ngôn ngữ | JavaScript | TypeScript (có thể đổi sau) |
| Khung | React + Next.js (App Router, Turbopack) | React thuần (Vite) |
| Giao diện | Tailwind CSS v4 | File `tailwind.config.js` kiểu v3 |
| Font | Be Vietnam Pro (tiêu đề và chữ thường) | Baloo 2, Inter |
| Hosting | VPS tại Việt Nam: BizFly Gói 4 hoặc Viettel IDC VPS PT 4 (2 vCPU, 4 GB RAM) | Vercel, Mắt Bão Premium Cloud Hosting |
| Database | PostgreSQL trên VPS + Drizzle ORM | Supabase |
| Đăng nhập | Better Auth | Supabase Auth, Clerk |
| Giọng nói, dịch | Soniox `stt-rt-v6` | Web Speech API |
| Thống kê truy cập | Chưa dùng | PostHog (ghi lại màn hình có dữ liệu khám) |

## 2. Lưu ý kỹ thuật

- Tailwind v4: chạy `npm ls tailwindcss` phải ra `4.x`. Màu, font khai báo bằng `@theme` trong `app/globals.css`. AI đưa code tạo `tailwind.config.js` là code kiểu cũ.
- Font: nạp bằng `next/font/google`, luôn có `subsets: ["vietnamese", "latin"]`.
- Mic trên điện thoại chỉ mở được qua HTTPS. VPS cài HTTPS bằng Let's Encrypt.
- API key Soniox và AI chỉ nằm trong file `.env` trên server, không đưa vào code trình duyệt, không đẩy lên GitHub.
- Trình duyệt chỉ nhận key tạm của Soniox (hết hạn nhanh), xin qua API route `/api/soniox-key`, chỉ người đã đăng nhập mới xin được.
- Tách người nói: bật `enable_speaker_diarization`. Tài liệu Soniox chưa nói rõ chạy cùng lúc với dịch được không, phải thử ngay đầu tuần 2.
- Phân quyền: gom việc kiểm tra "bác sĩ chỉ xem ca của mình" vào một hàm dùng chung, mọi API route đều gọi, có test riêng.
- Đọc lỗi ở 3 chỗ: F12 trên trình duyệt (Console, Network), Terminal đang chạy `npm run dev`, `pm2 logs` trên VPS.

## 3. Việc cần làm trong công cụ

- [ ] Phiếu đồng ý ghi rõ: ghi âm, chụp ghi chú, gửi cho dịch vụ nào, ở đâu
- [ ] Dùng mã ca thay tên bệnh nhân
- [ ] Trang viết tay không ghi tên, số điện thoại, địa chỉ; nếu có thì cắt khỏi ảnh trước khi gửi
- [ ] Không lưu file âm thanh ở bản đầu (chỉ âm thanh; ảnh và lời thoại có thể được lưu mã hóa tối đa 72 giờ theo Ngoại lệ 2 trong `AGENTS.md`)
- [ ] Đăng nhập bắt buộc, API key chỉ ở server

## 4. Dữ liệu bệnh nhân và pháp lý

- Chỉ dùng dữ liệu giả cho đến khi người phụ trách pháp lý duyệt.
- Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 và Nghị định 356/2025/NĐ-CP có hiệu lực từ 1/1/2026.
- Điều 26: xử lý dữ liệu sức khỏe cần sự đồng ý. Mỗi bệnh nhân tự đồng ý; ô "Đồng ý" không được tick sẵn.
- Điều 20: chuyển dữ liệu ra nước ngoài phải nộp hồ sơ đánh giá tác động trong 60 ngày từ lần chuyển đầu tiên.
- VPS Việt Nam chỉ giữ hồ sơ đã lưu ở trong nước. Giọng nói vẫn gửi sang Soniox, ảnh vẫn gửi sang AI ở nước ngoài.
- Không đưa dữ liệu thật vào gói miễn phí của Gemini, vì gói này dùng dữ liệu để cải thiện sản phẩm.
- Chưa có người duyệt phiếu đồng ý: cần giám đốc phòng khám chỉ định, nên có luật sư xem.

## 5. Thử AI đọc chữ viết tay

- Thử Claude, Gemini, FPT.AI Reader trên cùng bộ mẫu. Azure AI Vision và Amazon Textract không hỗ trợ chữ viết tay tiếng Việt.
- Mẫu: 8 bác sĩ, mỗi người 3–4 trang (24–32 trang), đã che tên và số điện thoại bệnh nhân.
- Chấm điểm: số liệu đúng (huyết áp, cân nặng, liều), chữ đúng, số chỗ đoán bừa không ghi `[không rõ]`, thời gian và giá mỗi trang.
- Không tin con số độ chính xác nhà cung cấp tự công bố; chỉ tin kết quả trên chữ của bác sĩ phòng khám.

## 6. Vận hành VPS

- Sao lưu: `pg_dump` mỗi đêm (dùng đúng lệnh trong `docs/04-van-hanh/sao-luu-va-khoi-phuc.md`, có cờ loại trừ kho lưu tạm), chép sang NAS công ty. Mỗi tháng thử khôi phục 1 lần.
- Bảo mật: bật tường lửa, SSH bằng key (không dùng mật khẩu), không mở cổng PostgreSQL ra internet, cài bản vá thường xuyên.
- Giám sát: Uptime Kuma báo khi web sập.
- Đóng gói bằng Docker Compose để chuyển VPS dễ.
- Viết sổ tay vận hành để người khác tiếp quản được.
- Thời gian bảo trì khoảng 2–4 giờ/tháng.

## 7. Chi phí và thuế

- Ngân sách tính VAT 10%: mức giảm xuống 8% chỉ áp dụng đến hết 31/12/2026.
- Soniox, Anthropic là công ty nước ngoài. Kế toán kiểm tra họ đã đăng ký thuế tại Việt Nam chưa:
  - Đã đăng ký: họ tự nộp thuế; công ty thường không khấu trừ được VAT đầu vào nhưng vẫn tính vào chi phí.
  - Chưa đăng ký: công ty khấu trừ và nộp thuế nhà thầu thay.
- Khoản từ 5 triệu đồng trở lên phải thanh toán không dùng tiền mặt.
- Giá Soniox không thống nhất: trang giá ghi $0.12/giờ đã gồm dịch, trang tiếng Việt ghi $0.18/giờ. Kiểm tra trong Soniox Console.
- Viettel IDC không ghi rõ giá VPS đã gồm VAT chưa.
- Dự trù (gồm VAT): 2 tháng làm khoảng 2,18 triệu; vận hành khoảng 1,68–2,03 triệu/tháng (200 giờ ghi âm, 500 ca/tháng, tỷ giá 26.250đ/USD).

## 8. Tiến độ

- Tháng đầu (15/12/2026–14/1/2027): demo đăng nhập, ghi âm, dịch, tách người nói, thử AI đọc chữ viết, gộp hồ sơ, xuất Word. Chưa lưu ca khám vào database, trừ 2 ngoại lệ trong `AGENTS.md`.
- Cài đặt VPS thêm khoảng 1 tuần, kế hoạch tháng đầu rất sát.
- Dấu hiệu trễ: hết tuần 2 mà ghi âm, dịch, tách người nói chưa ổn trên điện thoại thì lùi phần gộp hồ sơ sang tháng 2.

## 9. Đã chốt và còn chờ

- Ngôn ngữ: tiếng Việt; tiếng Anh là ngôn ngữ thứ 2; bệnh nhân dân tộc nói tiếng Việt lơ lái giọng. Tuần 2 thử vài đoạn giọng tương tự (giả lập hoặc nhân viên đồng ý).
- [ ] Người duyệt pháp lý và phiếu đồng ý
- [ ] Thu mẫu chữ viết của 8 bác sĩ
- [ ] Gửi form "VIET Y Form KCB 2026 - lần đầu" để lập bảng mục nào lấy từ ghi âm, mục nào lấy từ chữ viết tay (trước tuần 4)

## 10. Rủi ro và cách giảm

| Rủi ro | Cách giảm |
| --- | --- |
| Đọc sai chữ viết hoặc nghe sai số | Hiện nguồn gốc bên cạnh, bác sĩ xác nhận số |
| Phòng ồn, nói chồng tiếng | Micro đặt giữa hai người, nói lần lượt |
| AI thêm thông tin không có | Bắt buộc mỗi dòng có nguồn, không có thì bỏ |
| Mất mạng khi đang khám | Giữ chữ đã nhận trên màn hình, vẫn ghi tay được |
| Giọng dân tộc nghe sai nhiều | Thử sớm ở tuần 2, bác sĩ sửa ở màn hình duyệt |
| Mất dữ liệu trên VPS | Sao lưu mỗi đêm sang NAS, thử khôi phục hằng tháng |
| Bác sĩ xem được ca của người khác | Hàm kiểm tra quyền dùng chung, có test |
| Chỉ một người biết vận hành | Sổ tay vận hành, Docker Compose |
