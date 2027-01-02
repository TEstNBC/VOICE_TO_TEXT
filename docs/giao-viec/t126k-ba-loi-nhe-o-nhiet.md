# T126k: ba lỗi nhẹ của ô nhiệt

Sửa hẹp nhất có thể trên code T126j đã commit. Test viết sẵn: `test/t126k-ba-loi-nhe-o-nhiet.test.js`, KHÔNG sửa; mọi test khác vẫn phải đạt.

1. **Gõ lại cả cụm thì ý sau bị lặp** (`writeTempLine`, `lib/word-preview/measure-line.js`). `Trán: nóng, ẩm`, ô hiện `nóng`, gõ `nóng, ẩm` ra `nóng, ẩm | ẩm`. Nếu ý sau của chữ vừa gõ (`splitTempValue(value).tail`) trùng `extra` (không phân biệt hoa thường) thì bỏ `extra`. Khác thì vẫn giữ cả hai.
2. **Mẩu của số cũ bị coi là ghi chú** (`splitTempValue`, cùng tệp):
   - `36,7 độ`, `36,7 độ C`: `độ`/`độ C` là đơn vị như `°C`, chỉ khi sau nó là hết chuỗi, khoảng trắng + `(`, `(`, `;` hoặc dấu phẩy có khoảng trắng. `36,7 độ ẩm cao` thì `độ ẩm cao` vẫn là ghi chú. Ô hiện `36,7`.
   - `36,7 - 36,9` (cả `–`) và `36, 7` (số nguyên, dấu phẩy, khoảng trắng, đúng một chữ số, rồi hết chuỗi hoặc dấu tách): cả cụm là ý đầu, số mới thay hết.
3. **Ô báo đỏ ngay khi mở dù chưa gõ** (`isTypedKept`, `lib/word-preview/cell-typing.js`): `text === stored` thì trả `true`. Ví dụ `Trán: 9h: 36,7`, `Trán: nóng [xem lại]`.

4. **Bổ sung sau khi đọc diff lượt 1 (mục 1 đến 3 đã xong, giữ nguyên).** `LEADING_TEMP_RE` đang nuốt số của ghi chú: `36,7 - 8h sáng` và `36,7 - 2 lần đo` mất "8h", "2"; `36, 7 ngày` mất "7".
   - Khoảng `số - số`: số thứ hai phải là nhiệt độ (3x hoặc 40 đến 43, có thể có phần lẻ), ngay sau nó là hết chuỗi, khoảng trắng, `(`, `;`, dấu phẩy có khoảng trắng, `°` hoặc `?`. Không thì chỉ số đầu là ý đầu.
   - `36, 7`: ngay sau chữ số lẻ phải là hết chuỗi, `;`, dấu phẩy có khoảng trắng, `?`, hoặc khoảng trắng tùy chọn rồi `(`, `°`. Theo sau là chữ thì không phải số lẻ.

Mỗi tệp dưới 200 dòng, comment tiếng Việt, chỉ dữ liệu giả CA-001. Không đọc `node_modules`, không thêm thư viện, không sửa `docs/README.md`, không chạy `npm run build`. Xong khi `npm run lint`, `npm test` đạt hết.
