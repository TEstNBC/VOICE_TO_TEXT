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

## Bước 1 – kế hoạch (chỉ làm khi bước 0 đạt)
- Thêm nhà cung cấp `fpt-llm` cho OCR (`lib/ocr/providers/fpt-llm.js`) và phiếu xét nghiệm (`lib/labs`).
- Bật bằng `OCR_PROVIDER` / `LAB_PROVIDER` và `FPT_LLM_API_KEY`, `FPT_LLM_MODEL`.
- Giữ các chốt an toàn hiện có. Test dùng fetch giả.
- Nhà cung cấp `fpt` cũ (FPT.AI Vision) giữ nguyên.

## Bước 1 (đã làm, 28/12/2026)
- Kết quả bước 0 do người dùng chạy: `Qwen4-35B-A3B` đọc đúng 10/10 ý ở cả 2 ảnh giả.
- Adapter `lib/ocr/providers/fpt-llm.js`; `fpt-llm` có trong `OCR_PROVIDERS` và `LAB_PROVIDERS`.
- `LAB_PROVIDER` trống và `OCR_PROVIDER=fpt-llm` thì phiếu cũng dùng `fpt-llm`.
- Gộp hồ sơ và lọc triệu chứng: `OCR_PROVIDER=fpt-llm` chuyển sang `claude` (chưa dùng FPT).
- Chỉ đọc ảnh PNG/JPG/WebP; PDF trả 400, nhắc chụp ảnh, không gửi đi.
- `max_tokens` cộng thêm 4096 cho phần model suy nghĩ; không gửi `response_format`. Phần suy nghĩ: lấy chữ sau thẻ `</think>` cuối cùng (Qwen có thể chỉ trả thẻ đóng); `<think>` chưa đóng coi như rỗng.
- PDF bị chặn trước cả chế độ Demo (mục 2 và mục 3), câu báo "chụp ảnh (PNG/JPG/WebP)".
- Test: `test/t106-fpt-llm-provider.test.js` (fetch giả, không gọi FPT thật).
- Vẫn cần `AI_API_ENABLED=true` và `DEMO_MODE=false` để website gọi thật.

## Bước 2: bật riêng mục 2, 3 bằng FPT (đã làm, 28/12/2026)
- Người dùng đồng ý. Cờ mới `FPT_OCR_ENABLED=true` (`lib/ai/fpt-ocr-mode.js`) chỉ mở route `doc-chu` (mục 2) và `doc-phieu-xn` (mục 3), và chỉ khi nhà cung cấp của đúng mục đó là `fpt-llm`; cờ này không bao giờ làm gọi Claude/Gemini.
- `gop-ho-so`, `loc-trieu-chung`, `agent-runs` vẫn theo `AI_API_ENABLED` (mặc định tắt).
- Giao diện: `app/page.js` tính `ocrAiEnabled` / `labAiEnabled` ở server, mục 2/3 hiện nút đọc bằng AI, mục triệu chứng và gộp vẫn theo `aiApiEnabled`.
- Cách bật thử (dữ liệu giả): trong `.env` đặt `FPT_OCR_ENABLED=true`, `OCR_PROVIDER=fpt-llm`, để `LAB_PROVIDER` trống, `FPT_LLM_API_KEY`, `FPT_LLM_MODEL=Qwen4-35B-A3B`, giữ `AI_API_ENABLED=false`, rồi chạy lại server.
- Test: `test/t106-fpt-ocr-mode.test.js`.
