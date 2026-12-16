# Trợ lý bác sĩ – Luật chung cho mọi AI (Claude Code, Antigravity)

## Công nghệ đã chốt (không tự đổi)
- Next.js App Router, React, JavaScript (không TypeScript)
- Tailwind CSS v4: khai báo màu, font bằng @theme trong app/globals.css; KHÔNG tạo tailwind.config.js
- Font Be Vietnam Pro qua next/font/google, subsets ["vietnamese","latin"]
- PostgreSQL + Drizzle ORM, Better Auth, giọng nói: Soniox stt-rt-v6
- Hosting: VPS tại Việt Nam
- Tháng đầu (15/12/2026–14/1/2027) chưa lưu ca khám vào database

## Bảo mật (bắt buộc)
- Chỉ dùng dữ liệu giả. Dùng mã ca, không dùng tên bệnh nhân.
- API key chỉ ở server (.env). Trình duyệt chỉ nhận key tạm của Soniox qua /api/soniox-key, phải đăng nhập.
- Không lưu file âm thanh. Không log nội dung khám.
- Kiểm tra quyền "bác sĩ chỉ xem ca của mình" bằng một hàm dùng chung, có test.

## Cách làm việc
- Người dùng là người mới: trả lời tiếng Việt, giữ thuật ngữ tiếng Anh, comment tiếng Việt ở chỗ quan trọng.
- Mỗi lần một việc nhỏ. Cách đơn giản nhất. Không thêm thư viện nếu chưa hỏi.
- Thiếu thông tin quan trọng thì hỏi 1 câu, không đoán.
- Giao diện phải dùng được ở màn hình rộng 360px.
- Không báo "xong" khi chưa chạy lint, test, build.
- Không tự git push, không tự deploy.
