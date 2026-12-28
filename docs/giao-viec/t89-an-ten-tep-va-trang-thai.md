# T89: ẩn tên tệp, giữ trạng thái "Cần chỉnh sửa", tải Word ổn định, route bền hơn

Nguồn: báo cáo soát repo ngày 25/12/2026 (mục 1.2, 2.1, 2.3, 1.5, 1.4). Chỉ dữ liệu giả.

## Việc
1. **Không lưu/hiện tên tệp** (tên tệp có thể chứa họ tên bệnh nhân):
   - `hooks/use-case-drafts.js` (~dòng 93): `labFileName` không dùng `file.name`; thay bằng nhãn trung tính `Tệp 1 · 1,2 MB` (giữ `formatFileSize`). Comment đang nói "không lưu tên tệp" phải đúng với code.
   - `components/doctor/lab-source.js` (~dòng 51) hiện nhãn trung tính, không hiện tên gốc.
   - `hooks/use-handwriting-ocr.js` (~dòng 181): `fileItems` không chứa `name` gốc; dùng nhãn `Tệp N` + dung lượng. `components/doctor/handwriting-source.js` (~dòng 95-103) hiện `Tệp N · dung lượng`.
   - Tìm thêm mọi chỗ `file.name`/`.name` của File đưa vào state/UI trong `hooks/`, `components/doctor/` và sửa tương tự (không đổi tên tệp gửi multipart nếu server không lưu; nếu có gửi tên tệp lên server thì đổi thành tên trung tính như `tep-1.jpg`).
2. **Giữ trạng thái RETURNED** (`lib/review/case-workflow.js`): `SAVE_DRAFT` khi đang `RETURNED` giữ `RETURNED`; `EDIT_DRAFT` với chữ rỗng khi đang `RETURNED` giữ `RETURNED` (không về `EMPTY`). Test luồng `RETURNED → EDIT_DRAFT → SAVE_DRAFT → RETURNED → SUBMIT_REVIEW` hợp lệ.
3. **Tải Word ổn định** (`hooks/use-word-export.js` `triggerBlobDownload`): thu hồi object URL bằng `setTimeout(..., 1000)` sau khi click (vẫn gọi `URL.revokeObjectURL`).
4. **Route bền hơn**: `app/api/cases/route.js`, `app/api/cases/[id]/route.js`, `app/api/soniox-key/route.js` bọc `try/catch` theo mẫu `app/api/admin/agent-monitor/route.js`: lỗi bất ngờ trả 503 JSON câu cố định, `Cache-Control: no-store`, không lộ lỗi gốc; giữ nguyên thứ tự header → đăng nhập → quyền và mọi mã lỗi hiện có (401/403/404).
5. **Giới hạn giải nén** (`lib/word-export/ooxml-zip.js` ~dòng 60): `inflateRawSync(raw, { maxOutputLength: <phần còn lại của MAX_UNZIPPED_BYTES> })`, kiểm kích thước khai báo trước khi giải nén; vượt thì ném lỗi như nhánh vượt giới hạn hiện có.

## Luật
Đọc `AGENTS.md`. Không thêm thư viện, không đọc `.env*`, tệp < 200 dòng, comment tiếng Việt ở chỗ quan trọng, không `console.*` trong app/components/hooks/lib, giao diện dùng được ở 360px. Mỗi việc có test (bỏ phần sửa thì test hỏng). Không sửa tệp ngoài danh sách trừ test và chỗ dùng `file.name` tìm thêm ở mục 1.
