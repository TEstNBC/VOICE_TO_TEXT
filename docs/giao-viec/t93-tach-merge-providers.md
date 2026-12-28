# T93: tách `lib/merge/providers.js` cho dưới 200 dòng (không đổi hành vi)

## Vấn đề
`lib/merge/providers.js` dài 195 dòng, sát luật dưới 200 dòng. Nó chứa chọn nhà cung cấp, adapter Claude và adapter Gemini.

## Việc cần làm
1. Tạo `lib/merge/providers-shared.js` chứa các hàm dùng chung của hai adapter: `readMergeApiKey` và `mergeUpstreamError` (và hằng nếu cần), di chuyển NGUYÊN VĂN, `export` chúng.
2. Tạo `lib/merge/providers-gemini.js` chứa `generateMergeWithGemini` cùng hằng chỉ Gemini dùng (`GEMINI_MODEL_PATTERN`...), import từ `providers-shared.js`. KHÔNG để import vòng (tệp này không được import từ `providers.js`).
3. Trong `lib/merge/providers.js` giữ `resolveMergeProvider`, `generateMergeWithClaude`, import từ `providers-shared.js`, và re-export `export { generateMergeWithGemini } from "./providers-gemini.js"` để các nơi import cũ không phải sửa: `lib/merge/merge-service.js`, `lib/symptoms/symptom-service.js`, `test/merge-service.test.js`, `test/upstream-error.test.js` — KHÔNG sửa các tệp đó. Cập nhật comment đầu tệp cho đúng.
4. Giữ nguyên: `redirect: "error"`, thông báo lỗi chung (không lộ tên biến môi trường), cách phân loại lỗi upstream, thứ tự và tham số của mọi cuộc gọi `fetch`.
5. `test/t64-symptom-service-and-merge.test.js` có một danh sách tệp được quét (có chuỗi `"lib/merge/providers.js"`): thêm đường dẫn của HAI tệp mới vào đúng danh sách đó (đây là thay đổi test DUY NHẤT được phép), để tệp mới vẫn được quét.

Chỉ được đổi/tạo: `lib/merge/providers.js`, `lib/merge/providers-shared.js`, `lib/merge/providers-gemini.js`, và dòng danh sách trong `test/t64-symptom-service-and-merge.test.js`.

Test liên quan phải đạt: `test/merge-service.test.js`, `test/upstream-error.test.js`, `test/t64-symptom-service-and-merge.test.js`, `test/claude-draft-vong-1.test.js` và mọi test có nhắc `providers` (tìm bằng `git grep -l "providers" -- test`). Cuối cùng chạy thêm `node --test test/ocr-claude-provider.test.js`.

## Ràng buộc (AGENTS.md)
Chỉ dữ liệu giả. KHÔNG đổi hành vi: chỉ di chuyển mã, giữ nguyên từng ký tự của hằng số, regex, thông báo lỗi và thứ tự thực hiện. Không thêm thư viện, không `console.*`, không ghi log nội dung khám, không để khóa API lộ ra. Mỗi tệp sau khi tách phải dưới 170 dòng (đếm bằng `awk 'END{print NR}'`). Comment tiếng Việt, đầu tệp mới có 1-2 dòng comment nói tệp làm gì. Không sửa tệp test nào (trừ chỗ brief ghi rõ), không sửa tài liệu (docs/), không đổi tệp nào ngoài danh sách trong brief.

## Tiêu chí nghiệm thu
Chạy và báo kết quả: `npm run lint` đạt; `node --test` trên các tệp test liên quan (liệt kê trong brief) đạt, KHÔNG sửa test để cho đạt; không còn import vòng. Báo danh sách tệp, số dòng trước/sau của từng tệp, và các export giữ nguyên.
