# T80: test trực tiếp cho các mẫu chặn PII và liều thuốc (chỉ thêm test, không đổi code)

## Vấn đề
Các tệp `lib/merge/pii-guard-patterns.js` và `lib/merge/dosage-rx-patterns.js` là lớp chặn an toàn (che thông tin định danh, chặn lời kê đơn do AI tự thêm) nhưng chưa có test gọi thẳng từng mẫu. Hiện chỉ được kiểm gián tiếp qua bộ lọc lớn.

## Việc cần làm: tạo 2 tệp test mới (mỗi tệp dưới 190 dòng)
Đọc kỹ 2 tệp nguồn để chọn đầu vào ĐÚNG (mẫu chạy trên văn bản đã bỏ dấu và chữ thường ở các chỗ có ghi chú; mẫu có cờ `g` nên dùng `new RegExp(p.source, p.flags)` hoặc `String.match` / `matchAll`, tránh `lastIndex` dính giữa các ca).

1. `test/pii-guard-patterns.test.js`: mỗi hằng mẫu có ít nhất 1 ca KHỚP và 1 ca KHÔNG khớp, dữ liệu hoàn toàn giả:
   `CCCD_PATTERN` (đúng 12 chữ số khớp; 11 hoặc 13 chữ số không), `VN_MOBILE_PHONE_PATTERN`, `VN_LANDLINE_PHONE_PATTERN` (số giả dạng 09xxxxxxxx, +84..., 028xxxxxxxx; ngày giờ lâm sàng như "12/05/2026 14:30" hoặc huyết áp "120/80" KHÔNG được khớp), `LABELED_PII_PATTERN`, `NAME_AFTER_PATIENT_PATTERN` (tên giả "Bệnh nhân Nguyễn Văn Giả" khớp, một từ viết hoa thì không), `ADDRESS_NO_COLON_PATTERN`, `EMAIL_PATTERN`, `LEADING_CONCLUSION_PATTERN`, `INLINE_DIAGNOSIS_RX_PATTERN`, `NEGATION_CONTEXT_PATTERN`, `HISTORY_CONTEXT_PATTERN`, `SELF_REPORT_PATTERN`, `NEW_ORDER_PATTERN`, `BLOCKED_HEADING_PATTERN`, và `MASKED_PII_TOKEN` là chuỗi không rỗng.
2. `test/dosage-rx-patterns.test.js`: `DOSAGE_RX_PATTERN`, `BARE_VERB_DOSE_PATTERN` (khớp "uong paracetamol 2 vien"; không khớp "2 goi tra", "nho hon 5 mg", lời khuyên uống nước), `isSingleSelfReportedDose(clause, selfReportPattern)` (một cụm liều + từ tự khai đứng trước → true; hai cụm liều hoặc từ tự khai đứng sau → false), `dosageQuantitiesPresentInInput(matchText, rawInputNorm)` (số liều có trong nguồn → true, không có → false, "2viên" và "2 viên" coi như nhau), `legacyDosagePresentInInput` (cùng kiểu).

## Ràng buộc (AGENTS.md)
Chỉ dữ liệu giả, không tên hay số thật. Không sửa code sản phẩm, không thêm thư viện, không `console.*`, không ghi đĩa. Chỉ tạo đúng 2 tệp test trên; không sửa tệp nào khác. Dùng `node:test` và `node:assert/strict`, comment tiếng Việt. Nếu một mẫu hành xử khác điều bạn đoán, hãy ghi test theo HÀNH VI THẬT và ghi 1 dòng comment "lưu ý" (đừng sửa mẫu).

## Tiêu chí nghiệm thu
`node --test test/pii-guard-patterns.test.js test/dosage-rx-patterns.test.js` đạt; `npm run lint` đạt. Báo danh sách tệp, số ca, và mẫu nào hành xử lạ.
