# T35b: Che tên trong "ưu tiên" (M8) và chặn liều không có động từ kê (D)

## M8 — che tên người sau từ xưng hô
Ví dụ: `Ưu tiên xử lý: theo dõi huyết áp cho chị Nguyễn Thị Lan` đang lọt tên vào bản nháp.
- Tạo `lib/merge/honorific-name-mask.js`, xuất `maskHonorificNames(text)`: từ xưng hô (`anh|chị|ông|bà|cô|chú|bác|em|cháu|BN|bệnh nhân|người bệnh`, không phân biệt hoa thường) theo sau 1–4 từ VIẾT HOA chữ đầu → giữ từ xưng hô, thay phần tên bằng token che dùng chung (`MASKED_PII_TOKEN` trong `pii-and-rx-guard.js`, export nếu chưa có).
- Không che khi sau từ xưng hô là chữ thường (`chị bị đau`, `bác sĩ`), không che "Bác sĩ"/"BS".
- Áp dụng: trong `lib/merge/viet-y-extractor.js` cho `riskPriority.text` (khoảng dòng 173) và `pulseSummary` nếu dễ. KHÔNG gắn vào `maskResidualPii` (tránh che nhầm diện rộng).

## D — chặn liều không có động từ kê
`containsUnauthorisedDiagnosisOrRx` hiện chặn `cho uống 2 viên` nhưng lọt `uống 2 viên`, `ngậm 1 viên`, `tiêm 5 ml`.
- Chặn: (`uống|ngậm|tiêm|truyền|nhỏ|bôi`) + số + (`viên|gói|ống|ml|mg|giọt|lần/ngày`), có hoặc không dấu, KHI các số lượng đó không có trong dữ liệu nguồn (giữ cơ chế `dosageQuantitiesPresentInInput` hiện có).
- Không chặn lời khuyên sinh hoạt: `uống 2 lít nước`, `uống nước ấm`, `ngủ 7 tiếng`, `tập thở 10 phút`.
- `pii-and-rx-guard.js` đang 185 dòng: nếu vượt 200, tách mẫu regex sang file mới.

## Test
`test/viet-y-che-ten-va-lieu.test.js`: các ví dụ trên (phải che/không che, phải chặn/không chặn), và một ca qua `extractVietYClinicalData` thấy tên trong ưu tiên đã bị che.

## Ràng buộc
- CHỈ sửa: `pii-and-rx-guard.js`, file mới `honorific-name-mask.js` (và file regex nếu tách), `viet-y-extractor.js`, test mới. KHÔNG sửa `viet-y-phieu-parser.js`, `viet-y-draft-composer.js` (agent khác đang sửa).
- Không thêm thư viện, không `console.*`, comment tiếng Việt chỗ quan trọng.
