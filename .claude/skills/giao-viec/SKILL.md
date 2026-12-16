---
name: giao-viec
description: Chạy vòng khép kín cho một việc code (kế hoạch, code, test, soát).
disable-model-invocation: true
---
Việc cần làm: $ARGUMENTS

1. Dùng agent planner. Trình kế hoạch cho người dùng rồi DỪNG, chờ "ok".
2. Sau khi người dùng "ok": ghi kế hoạch đã duyệt vào docs/ke-hoach.md (ghi đè). Rồi giao Antigravity CLI viết code
   bằng Bash (timeout 600000), đúng lệnh này:
   agy --mode=accept-edits -p "Đọc AGENTS.md và docs/ke-hoach.md. Làm đúng kế hoạch, chỉ sửa file, không chạy lệnh terminal. Báo danh sách file đã đổi."
   - Chạy xong phải xem git status: mã thoát 0 chưa chắc là đã làm. Không có file nào đổi thì báo người dùng kèm output, rồi DỪNG.
   - Không tự viết code thay, trừ khi người dùng đồng ý. Không dùng --dangerously-skip-permissions.
   - Cần cài thư viện thì hỏi người dùng rồi tự chạy npm install.
3. Dùng agent tester. Có mục KHÔNG ĐẠT thì ghi lỗi và log vào cuối docs/ke-hoach.md (mục "Lỗi cần sửa"), chạy lại lệnh agy ở bước 2.
4. Dùng agent reviewer. Có lỗi NẶNG thì làm tương tự.
5. Tối đa 3 vòng sửa. Vẫn lỗi thì dừng, báo log và phương án.
6. Ghi 1 mục vào docs/nhat-ky.md: ngày, việc, file đổi, lỗi còn lại.
7. Báo cáo ngắn: đã làm gì, người dùng tự kiểm tra thế nào (từng bước), việc tiếp theo.
Không commit trước khi người dùng xác nhận đã tự kiểm tra.
