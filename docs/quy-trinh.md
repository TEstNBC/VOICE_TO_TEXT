# Quy trình hoạt động (tóm tắt chữ từ sơ đồ quy-trinh-dich-thoai.html)

1. Mic, camera → Web app bác sĩ (Next.js, Tailwind).
2. Giọng nói: web app gửi thẳng qua WebSocket tới Soniox stt-rt-v6, nhận về chữ, bản dịch, người nói.
3. Ảnh ghi chú tay: web app → API routes trên VPS Việt Nam (đăng nhập bằng Better Auth) → AI đọc chữ viết tay.
4. API routes: soniox-key, doc-chu, gop-ho-so. Key chính chỉ nằm ở server.
5. AI gộp 2 nguồn thành bản nháp, mỗi dòng ghi nguồn.
6. Bác sĩ duyệt, ký → xuất Word.
7. Từ tháng 2: lưu ca khám vào PostgreSQL, sao lưu mỗi đêm sang NAS công ty.
