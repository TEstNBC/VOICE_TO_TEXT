---
name: giao-viec
description: Chạy vòng khép kín cho một việc code (kế hoạch, code, test, soát).
disable-model-invocation: true
---

<!-- AUTO-GENERATED từ .claude/ bởi scripts/sync-ai-config.mjs — KHÔNG SỬA TAY (nguồn: .claude/skills/giao-viec/SKILL.md) -->

Việc cần làm: $ARGUMENTS

1. Dùng agent planner. Trình kế hoạch cho người dùng rồi DỪNG, chờ "ok".
2. Sau khi người dùng "ok": ghi kế hoạch đã duyệt (gồm mục "Tiêu chí nghiệm thu") vào docs/ke-hoach.md (ghi đè).
   Rồi giao Antigravity CLI viết code bằng Bash (timeout 600000), đúng lệnh này:
   ROOT_WIN="$(pwd -W 2>/dev/null || pwd)" && agy --mode=accept-edits --settings "{\"permissions\":{\"allow\":[\"mcp(codex-router_codex-router/codex_delegate)\"],\"deny\":[\"read_file(.env)\",\"read_file(.env.local)\",\"read_file(.env.production)\",\"read_file(.env.development)\",\"read_file($ROOT_WIN/.env)\",\"read_file($ROOT_WIN/.env.local)\",\"read_file($ROOT_WIN/.env.production)\",\"read_file($ROOT_WIN/.env.development)\"]}}" -p "Đọc AGENTS.md và docs/ke-hoach.md. Làm đúng kế hoạch, và sửa hết mục 'Lỗi cần sửa' nếu có. Chỉ sửa file, không chạy lệnh terminal (có thể gọi MCP codex_delegate theo cấu hình Agent Router, không đưa bí mật hay dữ liệu nhạy cảm vào prompt và luôn kiểm chứng lại kết quả). Báo danh sách file đã đổi."
   - Chạy xong phải xem git status: mã thoát 0 chưa chắc là đã làm. Không có file nào đổi thì báo người dùng kèm output, rồi DỪNG.
   - Không tự viết code thay, trừ khi người dùng đồng ý. Không dùng --dangerously-skip-permissions.
   - Cần cài thư viện thì hỏi người dùng rồi tự chạy npm install.
3. Dùng agent tester (dặn nó đọc docs/ke-hoach.md để lấy tiêu chí). Có mục KHÔNG ĐẠT thì ghi lỗi và log vào cuối
   docs/ke-hoach.md (mục "Lỗi cần sửa", ghi đè mục cũ), rồi quay lại bước 2.
4. Test đạt hết thì dùng agent reviewer. Có lỗi NẶNG thì ghi vào mục "Lỗi cần sửa" như bước 3, quay lại bước 2,
   và sau đó PHẢI chạy lại tester (bước 3) trước khi soát lại.
5. Mỗi lần quay lại bước 2 tính là 1 vòng sửa, tối đa 3 vòng tổng cộng (cả lỗi test lẫn lỗi soát).
   Vẫn lỗi thì dừng, báo log và phương án.
6. Ghi 1 mục vào docs/nhat-ky.md: ngày, việc, file đổi, lỗi còn lại.
7. Báo cáo ngắn: đã làm gì, người dùng tự kiểm tra thế nào (từng bước), việc tiếp theo.
8. Git: làm trên nhánh riêng của việc (ví dụ t3-soniox, tạo từ main mới nhất). Test và soát đạt thì commit, push nhánh, tạo Pull Request vào main.
   Không push thẳng main, không tự merge; người dùng tự xem PR rồi merge.
