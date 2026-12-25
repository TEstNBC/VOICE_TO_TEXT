# T85: test trực tiếp cho cờ xét nghiệm, câu triệu chứng và hàm phụ của bộ đọc nháp (chỉ thêm test, không đổi code)

## Vấn đề
Vài hàm thuần chưa có test gọi thẳng: cờ tính toán của xét nghiệm, kiểm câu triệu chứng có trung thành nguồn, chuẩn hóa lời nói, và hàm phụ của bộ đọc nháp Việt Y.

## Việc cần làm: tạo 3 tệp test mới
Đọc kỹ từng tệp nguồn (cả chú thích đầu hàm) để chọn đầu vào ĐÚNG; dữ liệu hoàn toàn giả.

1. `test/lab-computed-flags.test.js` cho `attachComputedLabFlags` trong `lib/labs/computed-flags.js` (mục có khoảng tham chiếu thì gắn cờ cao/thấp/bình thường đúng; thiếu khoảng, giá trị không phải số, danh sách rỗng; không làm hỏng mục đầu vào).
2. `test/symptom-phrase-speech.test.js` cho `lib/symptoms/symptom-phrase.js` (`NEGATION_WORDS`, `isTextFaithful`: câu đúng nguồn, câu thêm triệu chứng không có trong nguồn, phủ định bị bỏ mất) và `lib/symptoms/symptom-speech.js` (`normalizeSpeechText`, `prepareSpeechForAi`: khoảng trắng, dấu câu, chuỗi rỗng/null).
3. `test/viet-y-draft-parser-helpers.test.js` cho `lib/word-export/viet-y-draft-parser-helpers.js`: `detectSubBucket`, `MAJOR_SECTION_RULES`/`SUB_BUCKET_RULES` (tiêu đề nào vào mục nào), `SKIP_YBS_RE`, `SKIP_LINE_PATTERNS`, `TEMP_REFERENCE_RE`, `TEMP_MATCHERS`, `PI_MATCHERS`, `UNCERTAIN_CELL_RE`, `GENERIC_MARKER_RE` (mỗi mẫu ít nhất một ca khớp và một ca không khớp).

## Ràng buộc (AGENTS.md)
Chỉ dữ liệu giả. Không sửa code sản phẩm, không thêm thư viện, không `console.*`, không ghi đĩa. Chỉ tạo đúng các tệp test nêu trên; không sửa tệp nào khác (kể cả docs). `node:test` và `node:assert/strict`, comment tiếng Việt, mỗi tệp dưới 190 dòng. Nếu hàm hành xử khác điều bạn đoán, ghi test theo HÀNH VI THẬT và thêm 1 dòng comment "lưu ý" (đừng sửa hàm). Hàm cần tham số phụ thì đọc nơi gọi để dựng đúng.

## Tiêu chí nghiệm thu
`node --test` trên các tệp mới đạt; `npm run lint` đạt. Báo danh sách tệp, số ca, và hàm nào hành xử lạ.
