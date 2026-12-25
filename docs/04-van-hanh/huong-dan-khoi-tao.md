# Cách dùng

## Cài 1 lần
1. Cài Node.js bản LTS và Git.
2. Giải nén vào thư mục dự án C:\Users\ADMIN\Desktop\VOICE_CHAT_AI. Bật "Hidden items" để thấy thư mục .claude.
3. Chép bao-mat-va-rui-ro.md và quy-trinh-dich-thoai.html vào docs/.
4. App Claude > tab Code > Local > chọn thư mục dự án. Mở phiên mới.
5. Cài Antigravity CLI (xem https://antigravity.google/docs/getting-started/), mở terminal gõ agy, đăng nhập 1 lần, gõ agy --version.
6. Gõ /hooks để thấy hook Stop, gõ / để thấy giao-viec.

## Việc đầu tiên (chạy thẳng, không qua /giao-viec)
Khởi tạo project Next.js trong thư mục này (JavaScript, App Router, Tailwind v4, ESLint),
giữ nguyên các file đã có. Thêm script "test": "node --test". Chạy git init và commit đầu.
Đảm bảo .env* và .claude/.kiem-tra.json nằm trong .gitignore.

## Mỗi việc sau đó
1. /giao-viec Làm trang đăng nhập giao diện, chưa nối database
2. Đọc kế hoạch, gõ ok hoặc sửa.
3. Đợi báo cáo, tự mở web kiểm tra.
4. Muốn xem Gemini sửa gì: mở cùng thư mục bằng Antigravity IDE (chỉ xem, đừng sửa lúc đang chạy).
5. Ổn thì bảo Claude commit.

## Tạo khóa kho lưu tạm (`TEMP_SOURCE_KEY`)
Chạy lệnh sau để sinh khóa ngẫu nhiên 32 byte (base64) rồi dán vào biến `TEMP_SOURCE_KEY` trong tệp `.env`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Lưu ý: nếu đổi `TEMP_SOURCE_KEY`, các bản ghi kho tạm cũ đã mã hóa bằng khóa trước đó sẽ không đọc được nữa và làm lỗi cả lần đọc của ca đó. Đổi khóa xong phải xóa sạch kho tạm ngay: `DELETE FROM case_source_temp;` và `DELETE FROM hsba_draft;`.
