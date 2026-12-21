# T29 bước 2: orchestrator chạy chuỗi A1..A5 với model giả (mock)

Đọc `AGENTS.md`, `lib/agents/contracts.js` và `docs/02-ky-thuat/2026-12-21-he-thong-agent-nhieu-model.md` (mục 3, 5, 6).

## Mục tiêu
Viết bộ điều phối (orchestrator) chạy đủ chuỗi A1..A5 theo hợp đồng trong `contracts.js`. Lúc này **chưa gọi Claude hay Gemini thật**: mỗi agent là một hàm giả (mock) trả về dữ liệu đúng hình dạng hợp đồng.

## Phạm vi (chỉ được tạo/sửa 2 file)
1. `lib/agents/mock-agents.js`: hàm giả cho A1..A5, mỗi hàm nhận input và trả output đúng `AGENT_CONTRACTS`. Dữ liệu trả về chỉ dùng mã ca giả (CA-001), không có tên người.
2. `lib/agents/orchestrator.js`: hàm `runAgentChain({ caseCode, input, agents })`.

Không sửa file khác. Không đụng `lib/merge/`, `app/`, `components/`.

## Luật bắt buộc của orchestrator
- Chạy theo thứ tự: **A1 → (A2 và A3 song song, dùng Promise.all) → A4 → A5**.
- A5 **luôn chạy cuối**. Nếu A5 báo không đạt thì không trả bản nháp (trả trạng thái `blocked`).
- Áp trần tổng `GLOBAL_RUN_BUDGET_MS` cho cả lần chạy. Vượt trần thì dừng và trả `timeout`. Dùng `AbortController`.
- Mỗi agent có `timeoutMs` riêng lấy từ `AGENT_CONTRACTS`. Hết giờ thì coi là lỗi của agent đó.
- Retry đúng **1 lần** khi agent lỗi tạm thời (mã 429 hoặc 5xx, hoặc timeout). Không retry lỗi kiểm tra đầu vào/đầu ra.
- Kiểm tra input trước khi gọi mỗi agent (`validateAgentInput`) và output sau khi nhận (`validateAgentOutput`). Lỗi kiểm tra chỉ ghi tên trường, **không in giá trị**.
- Kết quả trả về là một object gồm: `status` (`ok` | `blocked` | `timeout` | `error`), `steps` (mỗi bước có `agentId`, `status`, `durationMs`, `attempts`), và `draft` (chỉ có khi `ok`).
- `steps` và kết quả **không được chứa nội dung khám** (không chép text vào log hay vào `steps`).
- Không dùng `console.log` cho dữ liệu ca. Không thêm thư viện mới.
- Mỗi file dưới 200 dòng. Comment bằng tiếng Việt ở chỗ quan trọng.

## Tiêu chí nghiệm thu
- `npm run lint`, `npm test`, `npm run build` đều đạt (lệnh test có thể chưa có test mới, vẫn phải không lỗi).
- `node -e` chạy được `runAgentChain` với mock và trả `status: "ok"`.

## Báo cáo cuối (tiếng Việt, ngắn)
Liệt kê file đã tạo, kết quả lint/test/build, và những gì chưa kiểm chứng được.
