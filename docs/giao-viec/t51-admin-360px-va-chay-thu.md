# T51: trang admin ở 360px và chạy thử một ca giả từ đầu đến cuối

Người dùng duyệt ngày 24/12/2026. Hai việc độc lập, hai agent Claude.

## Việc 1: sửa giao diện (nhánh `t51-admin-360px`)
- `components/admin/agent-monitor-panel.js`: bảng hiệu năng agent dùng `min-w-[460px]`, ở 360px phải cuộn ngang. Màn hình hẹp hiện dạng thẻ, từ `sm` trở lên giữ bảng.
- `components/admin/admin-shell.js`: thẻ số liệu `grid-cols-2` bị cắt chữ ở màn hình hẹp. Đọc được đủ nhãn và ghi chú ở 360px.
- Giữ nguyên dữ liệu, chữ và giao diện máy tính. File dưới 200 dòng.

## Việc 2: chạy thử, chỉ báo lỗi
Ca giả: lời khám + chữ viết tay + phiếu xét nghiệm -> bản nháp -> file Word. Đối chiếu từng ô với dữ liệu nhập. Không sửa code.

## Nghiệm thu
Việc 1: test, lint, build, reviewer đạt. Việc 2: bảng ô | nhập | Word | đúng/sai.