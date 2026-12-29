# T151: bộ 3 dòng và chữ ra lệnh dính tên thuốc

## Lỗi (còn lại sau T150)
1. `Tăng huyết áp` / `Đang dùng amlodipin` / `3 lần nhập viện`: bản trước T150 giữ dòng 3, bản T150 bỏ.
2. `stoplosartan`, `gapdoiamlodipin`, `x2amlodipin`... được coi là tên thuốc nên lọt phần nới.

## Cách sửa
- Bản nháp Claude: lọc theo luật trước T150 rồi mới lọc có nới; dòng luật cũ giữ thì luôn còn.
- Dòng "được cứu" ghép với hàng xóm mà bị chặn thì chỉ bỏ dòng được cứu.
- Phần nới chỉ nhận tên thuốc toàn chữ cái, không mở đầu bằng chữ ra lệnh.

## Tiêu chí đạt
- Không bộ dòng nào chặt hơn bản trước T150; ô không có chữ "tăng" cho kết quả y hệt.
- Chữ dính bị chặn ở bộ lọc Claude và A5; câu hợp lệ của T150 vẫn giữ.
- `test/t151*`, `test/t150*`, lint đạt.
