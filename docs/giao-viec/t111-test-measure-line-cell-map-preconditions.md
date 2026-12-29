# T111: test trực tiếp cho `measure-line.js`, `measure-cell-map.js` và `agent-run-preconditions.js`

## Vấn đề
Ba module chưa có test trực tiếp: `lib/word-preview/measure-line.js`, `lib/word-preview/measure-cell-map.js` và `lib/agents/agent-run-preconditions.js` (vừa tách ở T102 từ `agent-run-service.js`). Đã có test mẫu: `test/word-preview-*.test.js`, `test/agent-run-service*.test.js`.

## Việc cần làm
Đọc kỹ ba module (và module chúng import). Tạo đúng 2 tệp test mới: `test/word-preview-measure-line-cell-map.test.js` (hai module word-preview) và `test/agent-run-preconditions.test.js`. Với agent-run-preconditions kiểm: `checkChainPayloadSupport` và `checkLiveConfig` (mã trạng thái 400/503, thông báo lỗi, thứ tự ưu tiên, trường hợp mock và thật, thiếu khóa/DEMO_MODE), `safeRecordRun` (thành công, recordRun ném lỗi đồng bộ, Promise bị từ chối: đều không làm vỡ luồng, không rò nội dung khám vào lỗi). Với module đo: đầu vào rỗng/null, ký tự dài, tiếng Việt có dấu, giá trị biên.

## Ràng buộc (AGENTS.md)
Chỉ dữ liệu giả (mã ca CA-001...), không tên bệnh nhân. KHÔNG sửa code sản phẩm: CHỈ tạo các tệp test mới nêu trong brief. Dùng `node:test` + `node:assert/strict`, comment tiếng Việt, mỗi tệp test dưới 200 dòng, không thêm thư viện, không `console.*`. Test phải CHẶT: mỗi test phải đỏ nếu ai đó đổi hành vi (đọc code kỹ, thử chạy thật trước khi chốt kỳ vọng; chỉ khẳng định hành vi code THỰC SỰ có, đừng đoán; nếu thấy một hành vi trông như lỗi thì đừng khóa nó bằng test, hãy ghi vào báo cáo). Không sửa docs/ ngoài brief này, không sửa test cũ.

## Tiêu chí nghiệm thu
Chạy và báo kết quả: `npx eslint <các tệp test>`, `node --test <các tệp test>`. Báo danh sách tệp, số test, điều chưa chắc.
