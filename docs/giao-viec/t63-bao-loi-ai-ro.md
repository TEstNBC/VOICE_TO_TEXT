# T63: báo rõ lý do khi AI đọc ảnh, đọc phiếu, gộp hồ sơ bị lỗi

Người dùng đã duyệt ngày 25/12/2026. Nhánh `t63-bao-loi-ai-ro`.

## Vấn đề

Đọc phiếu xét nghiệm trả 502 sau 441ms. Màn hình chỉ ghi "tạm thời không phản hồi hợp lệ", nên không biết là sai khóa, hết lượt hay sai model.

## Phạm vi

1. Tạo `lib/ai/upstream-error.js` (hàm thuần, dưới 120 dòng):
   - `classifyUpstreamResponse(response)` (async): trả một mã lý do. Đọc thân lỗi JSON trong `try/catch`; đọc hỏng thì dựa vào mã HTTP. Chỉ dùng thân lỗi để SO KHỚP các mã cố định dưới đây, không trả nó ra ngoài.
   - `classifyUpstreamException(error)`: `TimeoutError` hoặc `AbortError` là `timeout`, còn lại là `network`.
   - `describeUpstreamError(serviceName, reason)`: trả câu tiếng Việt cho bác sĩ, bắt đầu bằng tên dịch vụ.
2. Dùng ở `lib/ocr/providers/gemini.js`, `lib/ocr/providers/claude.js`, `lib/merge/providers.js` (cả Claude và Gemini). Kết quả lỗi là `{ ok: false, status: 502, error, reason }`. HTTP trả cho trình duyệt vẫn là 502.
3. `lib/labs/lab-service.js` đang thay mọi lỗi bằng một câu chung: đổi sang `describeUpstreamError("Dịch vụ đọc phiếu xét nghiệm", result.reason)`. Nhánh 503 (thiếu khóa) giữ nguyên. Câu "quá dài vượt giới hạn" của Gemini cũng phải tới được bác sĩ ở phần phiếu xét nghiệm (mã `too_long`).
4. Không sửa `fpt.js`, `lib/agents/**`, giao diện hay prompt.
5. Đổi model Gemini mặc định từ `gemini-2.5-flash` thành `gemini-3.8-flash` ở `lib/ocr/constants.js`, `test/ocr-nhieu-tep-pdf.test.js`, `test/ocr-service.test.js` (đã tìm đủ, KHÔNG cần tìm thêm; `.env.example` do người soát tự sửa). Lý do: Google ngừng `gemini-2.5-flash` từ 1/12/2026 và tự chuyển sang bản lite (tài liệu Google, xem ngày 25/12/2026).
6. `gemini-3.8-flash` mặc định có suy nghĩ, và phần này có thể tính chung vào giới hạn độ dài. Thêm `GEMINI_THINKING_HEADROOM = 8192` ở `lib/ocr/constants.js`, cộng vào `maxOutputTokens` của cả hai lời gọi Gemini (đọc tệp và gộp). Không gửi tham số thinking. Tăng `MERGE_TIMEOUT_MS` lên 60000. Gộp bằng Gemini mà `finishReason` là `MAX_TOKENS` thì trả lỗi `too_long`, không dùng bản nháp bị cắt dở.

## Bảng phân loại

| Phản hồi | reason | Ý của câu báo |
| --- | --- | --- |
| 401; 403; 400 có `API_KEY_INVALID` | `bad_key` | Khóa AI bị từ chối, nhờ quản trị kiểm tra khóa trên máy chủ |
| 402; 400 có `FAILED_PRECONDITION`; 403 có `FREE_TIER_VERIFICATION_REQUIRED` (xét trước dòng `bad_key`); Claude 400 có `credit balance` | `billing` | Tài khoản AI chưa dùng được (gói cước hoặc khu vực) |
| 404 | `bad_model` | Tên model AI không còn dùng được |
| 429 | `quota` | Đã hết lượt dùng AI, thử lại sau |
| 500, 502, 503, 504, 529 | `overloaded` | Dịch vụ AI đang quá tải, thử lại sau ít phút |
| 400 khác, 413, 415 | `bad_request` | AI không nhận tệp hoặc nội dung này |
| Hết giờ chờ | `timeout` | AI trả lời quá lâu |
| Lỗi mạng | `network` | Máy chủ không kết nối được tới AI |
| 200 nhưng không có chữ | `empty` | AI không trả về nội dung nào |
| Mã lạ, reason thiếu hoặc lạ | `unknown` | Giữ câu cũ "tạm thời không phản hồi hợp lệ" |

## Bảo mật

- Không đưa khóa, tên biến môi trường, URL, thân lỗi gốc hay tên model vào câu báo hoặc log. Không thêm `console.*`.
- Test: thân lỗi giả chứa chuỗi `KHOA-GIA-123` và nội dung khám giả; JSON của kết quả không được chứa hai chuỗi đó.

## Test

`test/upstream-error.test.js`: đủ từng dòng của bảng, cả ba dịch vụ (đọc chữ, phiếu, gộp) với `fetchImpl` giả, thân lỗi không phải JSON, `response` là `undefined`. Test cũ phải giữ nguyên và vẫn đạt; test nào buộc phải đổi thì ghi rõ lý do ở cuối phần trả lời.

## Luật chung cho agy

- Lệnh terminal chỉ được dùng: `git status --short`, `git diff`, `npm run lint`, `npm test`. Muốn tìm chữ thì dùng công cụ tìm tệp, không dùng lệnh terminal. Làm liền một mạch tới khi xong, không dừng sau câu báo tiến độ.
- Chỉ sửa tệp trong phạm vi, tệp dưới 200 dòng, JavaScript, comment tiếng Việt ở chỗ quan trọng, không thêm thư viện.
- Không đọc `.env*`, không đọc `node_modules`, không đọc ngoài thư mục này. Không gọi `codex_delegate`. Không gọi API thật.
- Không commit, không push. Chạy `npm run lint` và `npm test`.
- Không chạy được build trong worktree. Test "Thư mục gốc chỉ chứa tệp cấu hình khung bắt buộc" luôn hỏng ở đây, bỏ qua.
