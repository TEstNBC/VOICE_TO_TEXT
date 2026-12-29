# T112: test trực tiếp cho `viet-y-draft-sections.js` và các công cụ MCP `ghi-nhap-hsba.js`, `danh-sach-ca.js`

## Vấn đề
`lib/merge/viet-y-draft-sections.js` (buildSection1Lines, buildSection3Lines, buildSection4Lines), `lib/mcp/tools/ghi-nhap-hsba.js` (draftLink, ghiNhapHsba) và `lib/mcp/tools/danh-sach-ca.js` (danhSachCa) chưa có test trực tiếp. Công cụ MCP đụng quyền "bác sĩ chỉ xem ca của mình" và kho tạm 72 giờ, nên test càng cần chặt (kiểm quyền, ca không tồn tại, chỉ dữ liệu giả, không rò nội dung khám).

## Việc cần làm
Đọc kỹ ba module và các module chúng gọi, xem test MCP cũ (`git grep -l "mcp" -- test`). Tạo đúng 2 tệp test mới: `test/viet-y-draft-sections.test.js` và `test/mcp-tools-ghi-nhap-danh-sach.test.js`. Với công cụ MCP: dựng ngữ cảnh người dùng giả như các test MCP cũ, kiểm đường thành công, người dùng không có quyền với ca, ca không tồn tại, đầu vào thiếu/sai kiểu, và đầu ra không chứa nội dung ngoài phạm vi. Với draft-sections: đầu vào đủ/thiếu từng trường, rỗng, ký tự lạ, thứ tự dòng.

## Ràng buộc (AGENTS.md)
Chỉ dữ liệu giả (mã ca CA-001...), không tên bệnh nhân. KHÔNG sửa code sản phẩm: CHỈ tạo các tệp test mới nêu trong brief. Dùng `node:test` + `node:assert/strict`, comment tiếng Việt, mỗi tệp test dưới 200 dòng (kể cả dòng trống), không thêm thư viện, không `console.*`. Test phải CHẶT: mỗi test phải đỏ nếu ai đó đổi hành vi (đọc code kỹ, thử chạy thật trước khi chốt kỳ vọng; chỉ khẳng định hành vi code THỰC SỰ có, đừng đoán). Nếu thấy một hành vi trông như lỗi của code gốc thì KHÔNG khóa nó bằng test, hãy ghi vào báo cáo. Không sửa docs/ ngoài brief này, không sửa test cũ. Trước khi viết, tìm test cũ bằng `git grep -l <tên hàm> -- test` để biết đã có gì và tránh trùng.

## Tiêu chí nghiệm thu
Chạy và báo kết quả: `npx eslint <các tệp test>`, `node --test <các tệp test>`. Báo danh sách tệp, số test, điều chưa chắc.
