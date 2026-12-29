# T119: Đọc chữ viết tay, đọc phiếu xét nghiệm, gộp hồ sơ dùng được model bất kỳ chuẩn OpenAI

Người dùng duyệt ngày 29/12/2026 ("duyệt, làm T119 cho cả OCR và merge"). T116 đã làm nhà `openai-compatible` cho soạn nháp. T119 thêm cùng nhà đó vào 3 chỗ còn lại để không phụ thuộc Claude: `OCR_PROVIDER`, `LAB_PROVIDER`, `MERGE_PROVIDER` (lọc triệu chứng đi theo merge). Mọi lớp an toàn hiện có giữ nguyên.

## Đã có sẵn (tôi đã làm, KHÔNG sửa)
`lib/ai/openai-compat.js`: `OPENAI_COMPAT_NAME` ("openai-compatible"), `readOpenAiCompatConfig(env, scope, failMessage)` (scope `ocr`|`lab`|`merge`) trả `{ok:true, config:{endpoint,model,apiKey}}` hoặc `{ok:false,status:503,error}`; `callOpenAiCompat({config, prompt, images:[{mime,bytes}], fetchImpl, timeoutMs, maxTokens})` trả `{ok:true,text,truncated?}` hoặc `{ok:false,status:502,reason}` (reason là mã cố định; dùng `describeUpstreamError(tênDịchVụ, reason)` ở `lib/ai/upstream-error.js` để dựng câu lỗi như fpt-llm/gemini). Cấu hình `.env`: `OPENAI_COMPAT_URL`, `OPENAI_COMPAT_API_KEY` (tùy chọn), `OPENAI_COMPAT_MODEL`, và model riêng `OCR_OPENAI_COMPAT_MODEL` / `LAB_OPENAI_COMPAT_MODEL` / `MERGE_OPENAI_COMPAT_MODEL`. Test: `test/t119-openai-compat-config.test.js`.

## Luật chung
- Chỉ dữ liệu giả. KHÔNG đọc `.env*` (chỉ `.env.example`). Không thêm thư viện. Mỗi tệp < 200 dòng (kể cả dòng trống), comment tiếng Việt, không `console.*`, không log nội dung khám.
- Tên nhà cung cấp mới: `openai-compatible` (chuỗi đúng như hằng `OPENAI_COMPAT_NAME`).
- Vẫn nằm sau cổng `AI_API_ENABLED` (`checkAiApiMode`). KHÔNG mở thêm ngoại lệ như `FPT_OCR_ENABLED` cho nhà này: không sửa `lib/ai/fpt-ocr-mode.js` và `lib/ai/ai-api-mode.js`.
- Lỗi trả về là câu cố định (503 thiếu/sai cấu hình, 502 qua `describeUpstreamError`), không lộ tên biến, khóa, địa chỉ, thân phản hồi. Khóa chỉ ở header `Authorization`. Không theo chuyển hướng. Địa chỉ https (http chỉ loopback) là do `readOpenAiCompatConfig` lo.
- Hành vi các nhà cũ (claude, gemini, fpt, fpt-llm) KHÔNG đổi; toàn bộ test hiện có phải còn đạt. Chữ ký adapter theo đúng adapter cùng loại (xem `lib/ocr/providers/fpt-llm.js` và `lib/merge/providers-gemini.js`).
- Test: fetch giả, mốc ngày 2099 hoặc đồng hồ, request route có `sec-fetch-site: same-origin`.

## Phần A (OCR + phiếu xét nghiệm)
- `lib/ocr/constants.js`: thêm `openai-compatible` vào `OCR_PROVIDERS`.
- `lib/ocr/providers/openai-compatible.js` (mới): `recognizeWithOpenAiCompat({bytes, mimeType, env, fetchImpl, prompt, maxTokens, timeoutMs})` cùng chữ ký/kiểu trả về với `recognizeWithFptLlm` (`{ok:true,text,truncated}`): scope `ocr`; chỉ nhận ảnh PNG/JPG/WebP (PDF -> 400 với câu hướng dẫn chụp ảnh, như fpt-llm; mime lạ -> 400), kiểm trước khi gọi mạng. Lưu ý phiếu xét nghiệm dùng scope `lab`: adapter nhận thêm tham số (ví dụ `scope = "ocr"`) hoặc làm hai hàm bọc mỏng; lab-service truyền scope `lab`.
- `lib/ocr/providers/index.js`: thêm vào `PROVIDER_ADAPTERS`. `lib/ocr/ocr-service.js` (dòng kiểm PDF `["fpt","fpt-llm"]`): thêm `openai-compatible`.
- `lib/labs/lab-service.js`: thêm vào `LAB_PROVIDERS`/`LAB_ADAPTERS`; `resolveLabProvider` khi `LAB_PROVIDER` trống và `OCR_PROVIDER=openai-compatible` thì dùng `openai-compatible`; kiểm PDF (dòng ~100) cũng áp cho nhà này; vẫn truyền `responseMimeType` chỉ cho gemini như cũ.
- `.env.example`: cập nhật comment ba biến `OCR_PROVIDER`, `LAB_PROVIDER` thêm `openai-compatible`; thêm khối `OPENAI_COMPAT_*` (URL, API_KEY, MODEL, và 3 biến model riêng) với ghi chú ngắn (https, http chỉ loopback, model đọc ảnh cho OCR/LAB, chỉ dữ liệu giả).
- Test mới `test/t119-ocr-lab-openai-compatible.test.js`: resolve (OCR_PROVIDER/LAB_PROVIDER, trống thì theo OCR), thiếu cấu hình 503 không lộ tên biến, payload (Bearer, ảnh data URL, redirect error), truncated -> cảnh báo bị cắt như gemini (xem test/ocr-bo-tu-chuan.test.js), PDF bị từ chối, nhà cũ không đổi (`resolveOcrProvider({})` vẫn claude), cổng `AI_API_ENABLED` vẫn chặn khi tắt và `FPT_OCR_ENABLED=true` KHÔNG mở cho `openai-compatible`.

## Phần B (gộp hồ sơ + lọc triệu chứng + tài liệu)
- `lib/merge/constants.js`: thêm vào `MERGE_PROVIDERS`.
- `lib/merge/providers-openai-compatible.js` (mới): `generateMergeWithOpenAiCompat({userPrompt, systemPrompt, responseMimeType, env, fetchImpl})` cùng chữ ký với `generateMergeWithGemini` (`{ok,text}` | lỗi qua `mergeUpstreamError`); scope `merge`; prompt hệ thống đặt thành đầu prompt (chuẩn chat có thể gửi 1 message user chứa systemPrompt + userPrompt, hoặc nếu cần thêm tham số `systemPrompt` cho `callOpenAiCompat` thì KHÔNG đổi hành vi nhà cũ: chọn cách đơn giản nhất và giải thích trong báo cáo); `MERGE_MAX_TOKENS`, `MERGE_TIMEOUT_MS`; kết quả bị cắt dở (`truncated`) -> `mergeUpstreamError("too_long")` như gemini.
- `lib/merge/providers.js` (hiện 114 dòng?): `resolveMergeProvider` nhận `MERGE_PROVIDER=openai-compatible`; khi `MERGE_PROVIDER` trống và `OCR_PROVIDER=openai-compatible` thì dùng `openai-compatible` (fpt/fpt-llm vẫn chuyển claude như cũ). Nếu `providers.js` sắp vượt 200 dòng thì tách vào tệp mới. Xuất lại adapter nếu `lib/symptoms/symptom-service.js` cần; xem `lib/symptoms/symptom-service.js` dòng 17-27 (hàm chọn nhà cho lọc triệu chứng): với `MERGE_PROVIDER`/`OCR_PROVIDER` tường minh nó dùng `resolveMergeProvider`, nên chỉ cần kiểm lại và thêm test, đổi code chỉ khi thật sự cần.
- `docs/04-van-hanh/trien-khai-vps.md`: thêm vào bảng biến môi trường nhóm `OPENAI_COMPAT_*` (ngắn, nhắc dữ liệu giả; tệp này vốn đã 204 dòng, chỉ thêm tối thiểu dòng bảng). KHÔNG sửa `.env.example` (phần A giữ).
- Test mới `test/t119-merge-openai-compatible.test.js`: resolve (MERGE_PROVIDER trực tiếp, trống theo OCR, `fpt`/`fpt-llm` vẫn claude, tên lạ 503), `mergeCaseRecord` live với fetch giả (tóm tắt đúng, nhãn nguồn qua hậu kiểm, lỗi 502 không lộ khóa/thân lỗi, thiếu cấu hình 503, truncated -> too_long), lọc triệu chứng chạy được với nhà này, nhà cũ không đổi.

## Tiêu chí nghiệm thu
`npx eslint .`, `node --test` test mới, `npm test`, `npm run build` đạt (trừ `project-layout-rules` lỗi riêng do `.git` của worktree). Mỗi agent báo: tệp đổi/tạo (số dòng), số test, lỗi cố ý đã thử, điều chưa chắc.
