# T96: tách `lib/agents/orchestrator.js` cho dưới 200 dòng (không đổi hành vi)

## Vấn đề
`lib/agents/orchestrator.js` dài 193 dòng, sát luật dưới 200 dòng.

## Việc cần làm
1. Tạo `lib/agents/orchestrator-step.js` chứa phần chạy MỘT bước agent: `MAX_RETRIES`, `createTaggedError`, `isRetryableError`, `invokeWithTimeout`, `executeStep` (đầu tệp cũ tới hết `executeStep`, trước comment "Chạy toàn bộ chuỗi"). Di chuyển NGUYÊN VĂN; `export` `createTaggedError` và `executeStep` (các hàm khác chỉ export nếu bắt buộc). Kèm các import mà phần đó cần (`./contracts.js`...).
2. Trong `lib/agents/orchestrator.js` giữ `runAgentChain` và import `createTaggedError`, `executeStep` từ tệp mới. Xóa import không còn dùng. GIỮ NGUYÊN export của `orchestrator.js` (`runAgentChain`): `lib/agents/agent-run-service.js` và các test KHÔNG được sửa.

Chỉ được đổi/tạo đúng 2 tệp: `lib/agents/orchestrator.js` và `lib/agents/orchestrator-step.js`.

Test liên quan phải đạt nguyên vẹn: `node --test test/orchestrator*.test.js test/agent-*.test.js`.

## Ràng buộc (AGENTS.md)
Chỉ dữ liệu giả. KHÔNG đổi hành vi: chỉ di chuyển mã, giữ nguyên từng ký tự của hằng số, regex, thông báo lỗi và thứ tự thực hiện. Không thêm thư viện, không `console.*`, không ghi log nội dung khám. Mỗi tệp sau khi tách phải dưới 170 dòng (đếm bằng `awk 'END{print NR}'`). Comment tiếng Việt, đầu tệp mới có 1-2 dòng comment nói tệp làm gì. Không sửa tệp test nào, không sửa tài liệu (docs/), không đổi tệp nào ngoài danh sách trong brief. Không có import vòng.

## Tiêu chí nghiệm thu
Chạy và báo kết quả: `npm run lint` đạt; `node --test` trên các tệp test liên quan đạt, KHÔNG sửa test để cho đạt. Báo danh sách tệp, số dòng trước/sau của từng tệp, và các export giữ nguyên.
