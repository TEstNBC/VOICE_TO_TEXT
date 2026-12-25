# T78: khu quản trị dùng được ở màn hình 360px (vùng chạm và cỡ chữ)

Nguồn: lượt soát chỉ đọc 25/12/2026. Chỉ sửa khu admin và trang đăng nhập; KHÔNG đụng `components/doctor/*` (đang có việc khác làm ở đó).

## Việc cần làm (class Tailwind, không đổi logic)
1. Nút cao dưới 40px thêm `min-h-10` (và bỏ `py-*` nhỏ nếu cần): "Đổi vai trò", "Thu hồi phiên" (`components/admin/accounts-panel.js` khoảng dòng 27 và 36), nút làm mới (`components/admin/agent-monitor-panel.js` khoảng dòng 102), "☰ Danh mục" và "↻ Làm mới" (`components/admin/admin-shell.js` khoảng dòng 129-141). Nút "Hiện/Ẩn" mật khẩu ở `app/login/page.js` khoảng dòng 119: đổi `px-3.5` thành `px-4`.
2. Chữ nhỏ `text-[10px]` và `text-[11px]` trong `components/admin/*.js` đổi thành `text-xs` (12px). Danh sách chỗ đã biết: admin-shell, accounts-panel, permissions-matrix-panel, access-log-panel, agent-monitor-panel, agent-performance-list, create-account-form. Dùng `grep -n "text-\[1[01]px\]" components/admin/*.js` để tìm đủ.
3. Chữ to hơn có thể làm tràn ô hẹp ở 360px (nhất là ô trong `grid-cols-2` và email dài): chỗ nào văn bản dài thêm `min-w-0` và `break-words` hoặc `truncate` cho ô đó. Không để xuất hiện thanh cuộn ngang của cả trang.
4. Không đổi chữ hiển thị, không đổi hành vi, không đổi màu. Bảng có dạng thẻ dưới 640px giữ nguyên.

## Ràng buộc
Không thêm thư viện. Mỗi tệp dưới 200 dòng (nếu một tệp đang sát 195 dòng thì đừng thêm dòng, chỉ đổi class trên dòng cũ). Chỉ sửa tệp trong `components/admin/` và `app/login/page.js`. Comment tiếng Việt khi cần.

## Tiêu chí nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt (test `project-layout-rules` lỗi `.git` trong worktree là bình thường). `grep -c "text-\[1[01]px\]" components/admin/*.js` ra 0 ở mọi tệp. Mọi nút liệt kê có `min-h-10`.
