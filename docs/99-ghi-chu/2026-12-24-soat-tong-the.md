# Báo cáo soát tổng thể dự án (2026-12-24)

Phạm vi: rà soát chỉ đọc đối chiếu `AGENTS.md` trên `app/`, `components/`, `lib/`, `scripts/`. Không đọc `.env*`, không sửa mã nguồn ngoài T50b, không kiểm tra DB/VPS thật và không chạy trình duyệt 360px thực tế.

## Bảng phát hiện

| Mức độ | file:dòng | lỗi | cách sửa |
| --- | --- | --- | --- |
| Nhẹ | `components/admin/agent-monitor-panel.js:132-133` | Bảng hiệu năng agent dùng `min-w-[460px]` (bọc trong `overflow-x-auto`), ở màn hình rộng 360px phải cuộn ngang để xem đủ 5 cột. | Nếu cần xem trọn không cuộn ngang trên mobile, chuyển sang dạng thẻ ở breakpoint nhỏ (`sm:hidden` / `hidden sm:table`). |
| Nhẹ | `components/admin/admin-shell.js:155` | Lưới thẻ số liệu `grid-cols-2 xl:grid-cols-4` không đổi về 1 cột ở màn hình hẹp; trên 360px mỗi ô còn hẹp (~160px) và dùng `truncate` cho nhãn/ghi chú. | Cân nhắc `grid-cols-1 sm:grid-cols-2 xl:grid-cols-4` nếu chữ bị cắt trên thiết bị nhỏ. |
| Nhẹ | `lib/admin/audit-memory.js:1`, `lib/admin/admin-service.js:1`, `lib/merge/bullet-sanitizer.js:1`, `lib/word-export/viet-y-draft-parser.js:1`, `lib/soniox/live-client.js:1`, `lib/merge/pii-and-rx-guard.js:1`, `components/admin/agent-monitor-panel.js:1` | Không có file nào vượt 200 dòng, nhưng 7 file này dài 196–198 dòng (rất sát ngưỡng 200 dòng). | Tách helper nhỏ khi cần chỉnh sửa thêm các file này để tránh vượt ngưỡng. |

## Các mục đã đạt theo `AGENTS.md`

- **API key ra trình duyệt:** Không thấy `NEXT_PUBLIC_*` làm lộ khóa mật. `/api/soniox-key` (`app/api/soniox-key/route.js:13-30`) bắt buộc đăng nhập, kiểm vai trò `doctor`, kiểm quyền ca qua `issueSonioxKey` và gắn `Cache-Control: no-store`.
- **Log nội dung khám:** Không phát hiện `console.*` in nội dung khám trong `app/api/**`.
- **Quyền "bác sĩ chỉ xem ca của mình":** Dùng chung helper `canViewCase` (qua `getCaseForUser`/`listCasesForUser`) và có test; các route `/api/soniox-key` và ghi chú viết tay đều kiểm quyền ca.
- **Lưu file âm thanh/ảnh/PDF/tên tệp:** Ảnh/PDF được đọc trên RAM, không ghi xuống đĩa hay DB. Ngoại lệ duy nhất `handwriting_note` (`lib/db/schema.js`) chỉ lưu văn bản theo bác sĩ + mã ca, không lưu ảnh/PDF hay tên tệp.
- **Giao diện 360px:** Các màn hình đã đọc trực tiếp (`doctor-workspace.js`, `merge-panel.js`, `admin-shell.js`, `agent-monitor-panel.js`) dùng responsive grid/flex; chưa phát hiện tràn trang cứng ngoài 2 ghi chú mức Nhẹ ở bảng trên.
- **Số dòng mã nguồn:** Không có file `.js/.jsx/.mjs/.css` nào trong `app/`, `components/`, `lib/`, `scripts/` vượt 200 dòng (dài nhất 198 dòng).
- **Công nghệ chốt:** JavaScript thuần (không TypeScript), Tailwind v4 dùng `@theme` (không `tailwind.config.*`), font `Be Vietnam Pro` đủ hai subset `["vietnamese","latin"]`.

## Giới hạn chưa kiểm chứng

- Chưa đọc `.env*` và chưa kiểm thử cấu hình deploy/sao lưu trên VPS Việt Nam.
- Chưa kiểm thử hiển thị thực tế bằng trình duyệt ở độ rộng 360px.
- Rà soát toàn bộ repo dựa trên đọc tĩnh và kiểm chứng lại các file trọng tâm (`app/api/soniox-key/route.js`, `components/admin/admin-shell.js`, `components/admin/agent-monitor-panel.js`, `components/doctor/doctor-workspace.js`, `components/doctor/merge-panel.js`).
