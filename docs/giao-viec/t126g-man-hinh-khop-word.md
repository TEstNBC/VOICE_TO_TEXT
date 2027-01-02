# T126g: vòng sửa cuối, số trên màn hình phải đúng là số in ra Word

Code T126d, e, f đã có trên nhánh (chưa commit), giữ phần đã đúng. Test viết sẵn: `test/t126g-man-hinh-khop-word.test.js`, KHÔNG sửa; `t126d`, `t126e`, `t126f` vẫn phải đạt.

1. **Nặng: bác sĩ sửa ô Trán thành 38,5 mà Word in 36,7.** Dòng `Trán: 36,7 | lòng bàn chân lạnh`: vế ghi chú bị `isLabelOnlyClause` (`lib/word-export/viet-y-temp-rows.js`) coi là nhãn thiếu số nên cả dòng thành trống; khi ghi, dòng mới chèn phía dưới, form Word lấy dòng đầu tiên là số cũ.
   - Chỉ để trống cả dòng khi vế không có số đứng TRƯỚC vế có số và là nhãn trần (`Trán, bàn tay: 36,5`).
   - Vế không có số đứng SAU một vế đã có nhãn và số là ghi chú: nối lại vào vế trước (giữ nguyên chữ và dấu ngăn), không thành vùng riêng. `splitMergedTempLine` cũng theo luật này để không mất ghi chú.
   - Chốt thêm ở `lib/word-preview/measure-cells.js`: khi phải chèn dòng mới mà trong ô đã có dòng nhắc nhãn của đúng vùng đó, chèn lên TRƯỚC dòng ấy.
2. **Nặng: câu kể có tên riêng bị bỏ** (`isIdentityLine`, `lib/word-export/viet-y-inline-fill.js`). `Người nhà đưa đến Việt Y khám vì đau ngực` bị bỏ vì hàm tìm hai chữ hoa ở bất kỳ đâu. Sửa: chỉ coi là tên khi từ 2 chữ viết hoa chữ đầu (hoặc viết hoa toàn bộ) đứng NGAY ĐẦU phần sau nhãn, sau khi bỏ qua các từ quan hệ, xưng hô đứng trước (mẹ, bố, cha, con, con trai, con gái, vợ, chồng, anh, chị, em, cô, chú, bác, ông, bà, tên, là; không phân biệt hoa thường).

Mỗi tệp dưới 200 dòng, comment tiếng Việt, chỉ dữ liệu giả CA-001. Không đọc `node_modules`, không thêm thư viện, không sửa `docs/README.md`, không chạy `npm run build`. Xong khi `npm run lint`, `npm test` đạt hết.
