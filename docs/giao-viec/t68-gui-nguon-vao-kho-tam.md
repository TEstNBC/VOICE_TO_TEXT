# T68: website gửi ảnh, phiếu XN và lời thoại vào kho tạm 72 giờ

## Vấn đề
T67 đã có kho tạm ở server. Giờ cần route và nút trên giao diện để bác sĩ đưa nguồn của ca vào kho, thấy được hạn xoá và tự xoá được. Đây là bước ① ② trong sơ đồ quy trình.

## Cần làm
1. Route mới `app/api/nguon-tam/route.js`, luôn `Cache-Control: no-store`, thứ tự bảo vệ giống `/api/doc-chu`: kiểm header/CSRF → đăng nhập + vai bác sĩ (`checkOcrDoctorAuth`) → đọc body có giới hạn → quyền xem ca (trong service T67).
   - `POST` multipart (`caseId`, `kind` = `ghi_chu` | `phieu_xn`, `seq`, `file`, `redactedConfirmed`): dùng lại `validateOcrRequestHeaders`, `readBoundedMultipartFormData`; kiểm loại tệp bằng magic bytes (`validateHandwritingImage` cho ảnh, `validateLabFile` cho phiếu XN). `redactedConfirmed` khác `"true"` → 400.
   - `PUT` JSON (`caseId`, `text`) cho lời thoại, ≤ 128 KB: chuẩn hoá NFKC rồi `maskResidualPii` trước khi lưu, `kind = loi_thoai`, `seq = 0`.
   - `GET ?caseId=`: trả danh sách metadata (loại, số tệp, hạn xoá), không trả nội dung.
   - `DELETE` JSON (`caseId`): xoá toàn bộ nguồn tạm của ca.
2. Hook mới `hooks/use-temp-sources.js`: gọi 4 phương thức trên, giữ trạng thái `{ ghi_chu, phieu_xn, loi_thoai, expiresAt }` của ca đang mở. Không dùng `localStorage`/`sessionStorage`.
3. Giao diện (giả định cần đối chiếu với code thật trước khi sửa):
   - `components/doctor/handwriting-source.js` và `lab-source.js`: sau khi bác sĩ chọn tệp VÀ đã tích ô "đã che họ tên và SĐT", gửi tệp vào kho tạm (song song với nút Đọc hiện có, không thay nút cũ).
   - `components/doctor/speech-source.js`: khi dừng ghi âm và đã có lời thoại, hiện nút "Gửi lời thoại cho Claude".
   - Dòng trạng thái chung của ca: "Đã lưu tạm cho Claude đến 10:15 28/12" + nút "Xoá bản lưu tạm". Giờ hiển thị theo giờ máy bác sĩ, dạng `HH:mm dd/MM`.
   - Dùng được ở màn hình 360px; chữ tiếng Việt; không đưa `process.env` vào components/hooks.
4. `docs/README.md` không cần đổi; cập nhật danh sách route trong test quét `no-store` nếu test đó liệt kê route cố định.

## Cấm
Không gửi tệp khi chưa tích ô đã che tên. Không lưu tên tệp. Không log nội dung. Không thêm thư viện. Không đổi hành vi các nút Đọc chữ, Đọc phiếu XN, Gộp hồ sơ. Mỗi file dưới 200 dòng. Không commit, push, tạo PR.

## Test (`test/nguon-tam-route.test.js`, dưới 200 dòng)
- Service: chưa tích ô che tên → 400; tệp sai magic bytes → 400; lời thoại có SĐT giả `0912 345 678` được che trước khi lưu (kiểm qua store giả).
- Tĩnh: route có `"Cache-Control": "no-store"`; hook không có `localStorage`/`sessionStorage`/`process.env`.

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt. Tự thử trên máy dev với `bacsi1`, ca CA-001: chọn 2 ảnh giả + 1 PDF giả, ghi lời thoại demo, thấy dòng hạn xoá; bấm Xoá thì `GET` trả rỗng.
