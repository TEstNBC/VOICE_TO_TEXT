# T126j: ghi ô nhiệt từ nháp lúc mở ô

Người dùng đã đồng ý. Code T126d đến T126i có sẵn trên nhánh (chưa commit), giữ phần đã đúng. Test viết sẵn: `test/t126j-ghi-o-tu-nhap-luc-mo.test.js`, KHÔNG sửa; `t126d` đến `t126i` và các test khác vẫn phải đạt.

Gốc lỗi: màn hình ghi sau mỗi phím, phím sau ghi chồng lên kết quả phím trước. Hậu quả: ý sau bị nhân đôi, dòng Trán rác khi gõ `36,7 tay run`, dấu `|` lọt ra chữ in.

1. **`lib/word-preview/cell-typing.js` (mới), hàm thuần:**
   - `startCellTyping(draft)` trả `{ base: draft, last: draft }`, `base` là nháp lúc mở ô.
   - `typeCell(session, draft, cell, text)` trả `{ session, nextDraft }`, `nextDraft = writeMeasureCell(base, cell, text)`, `session.last = nextDraft`, không sửa session cũ.
   - Nháp bị nguồn khác đổi (`draft !== session.last`): nếu ô `cell.blockKey` của `draft` giống của `last` thì `base` mới = `draft` với ô đó thay bằng ô của `base` cũ (`replaceEditableBlockInDraft`); nếu chính ô đó bị đổi thì `base` mới = `draft`.
   - `isTypedKept(cell, text, stored)`: nháp có giữ đủ chữ vừa gõ không. Đúng khi chữ gõ bằng `cleanTypedValue` của nó và ý đầu bằng `stored`. So sánh theo `normalize` đang có trong `word-paper-cell.js` (chuyển hàm đó sang đây).
2. **`components/doctor/word-paper-editing.js`:** giữ session bằng `useRef`, tạo khi `open`; `writeCell` dùng `typeCell`. **`word-paper-cell.js`:** `isRejected = !isTypedKept(...)`, để gõ `36,7 đo lại` không báo sai "Nháp chỉ ghi: 36,7".
3. **`measure-line.js`, `measure-cells.js` (chỉ mục 4d):**
   - Ô chỉ hiện Ý ĐẦU: `Trán: 36,7; đau đầu` đọc ra `36,7`; `36,7 đo 8h` ra `36,7`; `nóng, ẩm` ra `nóng`; `[36,7?] lúc 9h` ra `[36,7?]`. Dùng chung một hàm tách ý đầu và ý sau với `trailingClauses`, áp dụng cả khi đọc từ `parseRow`. Mục 4e giữ nguyên.
   - `writeTempLine`: bỏ hẳn cột trống đánh dấu. Ý sau của dòng trong `base` luôn được giữ làm ghi chú. Chữ vừa gõ ghi nguyên văn (`Trán: nóng, ẩm`). Ý sau mà mở đầu bằng `trong chuẩn`/`ngoài chuẩn (…)` thì bỏ cụm đó như ghi chú hiện nay.
   - `readRowLine` mục 4d: dòng `Trán: 36,7 tay run`, `Trán: 36,7 (chân lạnh)`, `Trán: 36,7 (tay run 2 bên)` là dòng của Trán, sửa tại chỗ, không chèn dòng mới. Chỉ trả `null` khi dòng chiếm nhiều vùng (`claimedRows(line).size > 1`, giữ như nay) hoặc phần sau có tên vùng khác đi liền một số nhiệt 3x/4x (`Trán: 36,7 Lòng bàn tay 36,2`).
4. Tên hàm, comment tiếng Việt, mỗi tệp dưới 200 dòng, chỉ dữ liệu giả CA-001.

Không đọc `node_modules`, không thêm thư viện, không sửa `docs/README.md`, không chạy `npm run build`. Xong khi `npm run lint`, `npm test` đạt hết.
