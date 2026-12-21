# T29 bước 5: nối giao diện với chuỗi agent (thiết kế chi tiết)

Tiếp nối `2026-12-21-he-thong-agent-nhieu-model.md`. Tài liệu này chốt cách nối chuỗi agent (A1..A5) vào nút Gộp mà **không phá** luồng cũ và Tờ mẫu Word T27.

## 1. Quyết định của người dùng (21/12/2026)
1. **Chạy song song, giữ nút Gộp cũ.** Chuỗi agent là đường thử nghiệm qua `POST /api/agent-runs`; so kết quả hai đường.
2. **A2/A3 gọi Claude đọc lại ảnh.** Làm ở giai đoạn 2 (mục 4); giai đoạn 1 nhận văn bản OCR đã có để chạy được chuỗi sớm.
3. **A1 và A5 gọi Claude.** Quyết định của mình: A5 chạy **bộ lọc bằng code trước** (PII, kê đơn, chẩn đoán); code chặn thì dừng, code cho qua mới hỏi Claude. Lý do: model có thể bỏ sót, còn code thì kiểm thử được.
4. **Bật bằng cờ `AGENT_CHAIN_ENABLED`** trong `.env`, mặc định tắt (không đặt hoặc khác `true` thì route trả 404 và giao diện ẩn nút).

## 2. Hai phát hiện khi khảo sát
- **Định dạng đầu ra của A4 phải khớp bộ hậu kiểm hiện có.** `sanitizeAndValidateMergedBullets` chỉ giữ dòng `- ... [Nguồn: ghi âm]` (hoặc `viết tay`, `bác sĩ`) và phải bám vào dữ liệu đầu vào. Prompt A4 hiện dùng nhãn `[Lời khám]`, nên sẽ bị bộ hậu kiểm loại hết. Cần đổi prompt A4 sang đúng định dạng của `MERGE_SYSTEM_PROMPT`, và không viết lại bảng xét nghiệm (server tự ghép bảng chuẩn).
- **Giữ nguyên bước hậu kiểm và lắp ráp.** Route mới chạy chuỗi rồi đưa `draft` của A4 qua `sanitizeAndValidateMergedBullets` và `composeVietYDraft` y như `merge-service.js`, nên phần trả về có cùng hình dạng `{ mode, provider, draft, bulletCount, sourcesUsed, durationMs }` và Tờ mẫu Word dùng được mà không đổi.

## 3. Giới hạn của giai đoạn 1
- Chưa hỗ trợ ghi chú bác sĩ (`doctorNote`) trong chuỗi: nếu có thì route trả 400 kèm lời giải thích. Lý do: hợp đồng A4 chưa có trường này.
- A2/A3 chỉ chuyển tiếp dữ liệu đã đọc (chỉ số xét nghiệm đã tính, văn bản chữ viết tay).
- Chưa có nút chạy lại từng agent (đã chốt: chỉ chạy lại cả chuỗi).

## 4. Chia việc (mỗi nhóm một lượt agy, có test)
| Nhóm | Nội dung | Tệp chính |
| --- | --- | --- |
| 5a | Client gọi Claude dùng chung, agent A1, agent A5 (code trước, Claude sau), sửa prompt A4 | `lib/agents/claude-client.js`, `agent-a1-claude.js`, `agent-a5-safety.js` |
| 5b | Bộ agent theo từng yêu cầu (A2/A3 chuyển tiếp) và dịch vụ chạy chuỗi: auth, cờ, kiểm quyền ca, hậu kiểm, ghi metadata | `lib/agents/agent-set.js`, `agent-run-service.js`, `app/api/agent-runs/route.js` |
| 5c | Giao diện: cờ truyền xuống, hook gọi route, nút "Gộp bằng chuỗi agent (thử nghiệm)" và hiện trạng thái từng bước | `hooks/use-agent-run.js`, `components/doctor/*` |
| 5d | (Giai đoạn 2) A2/A3 đọc ảnh bằng Claude | sau khi 5a-5c đã ổn |

## 5. Quy tắc chung cho mọi nhóm
- Mọi lỗi trả về người dùng là câu cố định, không chứa nội dung khám, khóa hay lời trả về của nhà cung cấp.
- Metadata ghi qua `buildAgentRunRows` + `saveAgentRun`. Nhận `{ ok: false }` thì vẫn trả kết quả cho bác sĩ (không để lỗi ghi metadata làm hỏng thao tác).
- Không `console.*` trong `lib/` (test toàn dự án cấm). Không lưu ảnh, âm thanh hay nội dung khám ra đĩa hay DB.
- Chỉ dùng dữ liệu giả CA-001/CA-002 khi thử.
