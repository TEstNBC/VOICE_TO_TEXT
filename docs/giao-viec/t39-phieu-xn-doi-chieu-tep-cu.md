# T39: phiếu xét nghiệm không so ảnh mới với chỉ số cũ

## Lỗi (có sẵn, reviewer T37 báo)
`hooks/use-lab-ocr.js` gửi tệp đang chọn đi đối chiếu kể cả khi tệp đó chưa được đọc; `labItems` vẫn là chỉ số của tệp cũ, nên đối chiếu sinh cảnh báo sai.

## Sửa
- Hook nhớ đúng đối tượng File của lần đọc thành công gần nhất mỗi ca (`readFileByCaseIdRef`), dọn khi rời màn hình.
- `getFirstFile()` chỉ trả tệp nếu nó chính là tệp đã đọc (hàm thuần `onlyIfReadFile` trong `lib/agents/agent-run-request.js`).
- Test: `test/phieu-xn-doi-chieu-tep-cu.test.js`.

## Nghiệm thu
Lint, test, build đạt. Chọn tệp mới mà chưa bấm đọc rồi chạy chuỗi agent: không gửi phiếu đi đối chiếu.
