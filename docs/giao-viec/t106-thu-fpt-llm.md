# T106: thử API FPT (token-api.fpt.ai) cho mục 2 (ảnh chữ viết tay) và mục 3 (phiếu xét nghiệm)

Người dùng duyệt phương án ngày 28/12/2026: làm **bước 0** (thử nhanh) trước, đạt mới viết code cho web.

## Bước 0 (nhánh `t106-thu-fpt-llm`)
- `scripts/tao-anh-gia-fpt.ps1`: tạo 2 ảnh **giả** (CA-001) vào `tmp/thu-fpt/`.
- `scripts/thu-fpt-llm.mjs`:
  - liệt kê model (`GET /models`);
  - thử 1 câu chữ ngắn;
  - gửi 2 ảnh giả kèm đúng prompt web đang dùng (`HANDWRITING_OCR_PROMPT`, `LAB_OCR_PROMPT`);
  - chấm số ý đọc đúng.
  - Không in key, không đọc `.env`, không theo chuyển hướng, timeout 90 giây.
- Người dùng tự chạy với key của mình (xem đầu tệp script).
- Đã kiểm: máy chủ trả `401 Access denied` với key giả, nên xác thực bằng `Authorization: Bearer`.

## Chưa xác nhận (cần người dùng)
- Gói có miễn phí không (quy định công ty: không dùng API trả phí ngoài).
- Tên model đọc ảnh. Model có đọc được PDF không.
- Dữ liệu gửi lên có bị lưu hay dùng huấn luyện không, máy chủ đặt ở đâu.
- Chỉ dùng dữ liệu giả cho tới khi người phụ trách pháp lý duyệt.

## Bước 1 (chỉ làm khi bước 0 đạt)
- Thêm nhà cung cấp `fpt-llm` cho OCR (`lib/ocr/providers/fpt-llm.js`) và phiếu xét nghiệm (`lib/labs`).
- Bật bằng `OCR_PROVIDER` / `LAB_PROVIDER` và `FPT_LLM_API_KEY`, `FPT_LLM_MODEL`.
- Giữ các chốt an toàn hiện có. Test dùng fetch giả.
- Nhà cung cấp `fpt` cũ (FPT.AI Vision) giữ nguyên.
