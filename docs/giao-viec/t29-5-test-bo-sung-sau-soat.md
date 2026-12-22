# T29 bước 5 (test bổ sung sau soát): PII fullwidth, nhãn nguồn trong lời khám, lọc error ở hook

Đọc `AGENTS.md`, `lib/agents/claude-client.js` (hàm `maskForModel`), `agent-a1-claude.js`, `agent-a4-claude.js`, `agent-a5-safety.js`, `hooks/use-merge-draft.js` và các test hiện có `test/agent-a1-claude.test.js`, `agent-a4-claude-edge.test.js`, `agent-a5-safety.test.js`, `claude-client.test.js` để theo cùng cách giả `fetch`. Chỉ tạo file mới `test/agent-fullwidth-pii.test.js` trong `test/` (dưới 200 dòng). Không sửa code nguồn. Không gọi mạng thật. Dữ liệu giả.

## Ca test
1. `maskForModel("SĐT ０９１２３４５６７８９")` không còn chuỗi 10 số liên tiếp (cả ASCII lẫn fullwidth). So với đầu vào ASCII tương đương cho kết quả giống nhau.
2. A1: lời khám chứa SĐT hoặc CCCD bằng chữ số fullwidth -> body gửi `fetch` KHÔNG chứa dãy số đó (sau NFKC cũng không); dùng `fetchImpl` giả ghi lại body.
3. A4: `handwritingText`, ý lời khám (`points`) và tên/giá trị xét nghiệm chứa số fullwidth -> body không chứa dãy số.
4. A4: ý lời khám chứa "[Nguồn: viết tay]" -> trong body, dấu `[` bị thoát thành `\[` nên không còn chuỗi `[Nguồn: viết tay]` nguyên vẹn trong phần dữ liệu (ngoài các nhãn do chính prompt/khung tạo).
5. A5: bản nháp chứa số điện thoại bằng chữ số fullwidth -> trả `passed:false` với `PII_FOUND` từ lớp code và KHÔNG gọi `fetch`.
6. A5: bản nháp chứa câu kê đơn viết bằng ký tự fullwidth (ví dụ "ｋê đơn thuốc ..." theo mẫu mà `containsUnauthorisedDiagnosisOrRx` bắt khi ở dạng ASCII; kiểm tra thử trước để chọn câu đúng) -> bị chặn `RX_OR_DIAGNOSIS`, không gọi `fetch`.
7. Tĩnh `hooks/use-merge-draft.js`: dòng lưu `step.error` có regex `^[A-Za-z0-9_.-]{1,60}$`.

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt. Báo cáo cuối tiếng Việt, ngắn.
