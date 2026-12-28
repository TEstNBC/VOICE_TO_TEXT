# T92: tách `lib/merge/bare-drug-order.js` cho dưới 200 dòng (không đổi hành vi)

## Vấn đề
`lib/merge/bare-drug-order.js` dài 198 dòng, sát luật dưới 200 dòng của dự án, và là lớp chặn "kê đơn trần" (tên thuốc không có lệnh của bác sĩ) nên sửa sau này rất dễ vượt giới hạn.

## Việc cần làm
1. Tạo `lib/merge/bare-drug-order-data.js` chứa các bảng dữ liệu thuần: `COMMON_DRUG_NAMES`, `DRUG_SUFFIXES`, các tập từ khóa/động từ (`SINGLE_WORD_VERBS`, `TWO_WORD_VERBS`, `POST_DRUG_VERBS`) và các mẫu regex hằng (`NON_ORDER_INTERVENING_PATTERN`, `CLAUSE_SPLIT_WITH_SEP`, `LIST_SEPARATOR_PATTERN`, `EXTRA_SELF_REPORT_PATTERN`). Di chuyển NGUYÊN VĂN, đánh dấu `export` những gì cần dùng lại.
2. Trong `lib/merge/bare-drug-order.js`: import từ tệp dữ liệu mới, và GIỮ NGUYÊN các export hiện có cho nơi dùng cũ: `COMMON_DRUG_NAMES`, `DRUG_SUFFIXES` (re-export bằng `export { COMMON_DRUG_NAMES, DRUG_SUFFIXES } from "./bare-drug-order-data.js"` hoặc tương đương), `isRecognizedDrugName`, `hasUnauthorisedBareDrugOrder`. Hai nơi đang import: `lib/claude-draft/claude-rx-patterns.js` và `lib/merge/pii-and-rx-guard.js` — KHÔNG sửa hai tệp đó.
3. Không đổi logic hàm (`stripTrailingE`, `extractSourceWordSet`, `findDrugOrdersInClause`, `hasUnauthorisedBareDrugOrder`).

Chỉ được đổi/tạo đúng 2 tệp: `lib/merge/bare-drug-order.js` và `lib/merge/bare-drug-order-data.js`.

Test liên quan phải đạt nguyên vẹn: `test/chan-thuoc-khong-lieu.test.js`, `test/claude-draft-vong-1.test.js`, `test/ocr-bo-tu-chuan.test.js` và mọi test có nhắc `bare-drug-order` (tìm bằng `git grep -l bare-drug-order -- test`). Cuối cùng chạy thêm `node --test test/pii-guard-patterns.test.js test/dosage-rx-patterns.test.js`.

## Ràng buộc (AGENTS.md)
Chỉ dữ liệu giả. KHÔNG đổi hành vi: chỉ di chuyển mã, giữ nguyên từng ký tự của hằng số, regex, thông báo lỗi và thứ tự thực hiện. Không thêm thư viện, không `console.*`, không ghi log nội dung khám, không để khóa API lộ ra. Mỗi tệp sau khi tách phải dưới 170 dòng (đếm bằng `awk 'END{print NR}'`). Comment tiếng Việt, đầu tệp mới có 1-2 dòng comment nói tệp làm gì. Không sửa tệp test nào (trừ chỗ brief ghi rõ), không sửa tài liệu (docs/), không đổi tệp nào ngoài danh sách trong brief.

## Tiêu chí nghiệm thu
Chạy và báo kết quả: `npm run lint` đạt; `node --test` trên các tệp test liên quan (liệt kê trong brief) đạt, KHÔNG sửa test để cho đạt; không còn import vòng. Báo danh sách tệp, số dòng trước/sau của từng tệp, và các export giữ nguyên.
