# Giao việc T28: test cho sao chép / tải .txt và tóm tắt người nói ở khối "01 · Lời trao đổi"

Đọc `AGENTS.md` trước (tiếng Việt, chỉ dùng mã ca giả, không lưu file âm thanh hay nội dung khám xuống đĩa, không thêm thư viện, mọi file `< 200` dòng).

## 1. Bối cảnh
- `lib/soniox/transcript-export.js` (mới) có 3 hàm thuần: `countSpeakers(text)`, `summarizeSpeakers(text)`, `buildTranscriptFileName(date)`.
- `components/doctor/speech-source.js` đã có nút **Sao chép**, **Tải xuống .txt** và dòng **Phát hiện N người nói** (đọc nhãn `[Người nói X]:` do bộ ghép `lib/soniox/transcript-assembler.js` gắn).

## 2. Việc cần làm
1. Tạo `test/transcript-export.test.js` dùng `node:test` + `node:assert/strict`, đúng kiểu các test khác trong `test/`:
   - `countSpeakers`: văn bản không có nhãn → 0; 2 nhãn khác nhau → 2; nhãn lặp lại không đếm thêm; chuỗi rỗng/`null` không lỗi.
   - `summarizeSpeakers`: đếm đúng số lượt và số từ của từng người theo thứ tự xuất hiện; văn bản không nhãn → mảng rỗng.
   - `buildTranscriptFileName`: đúng mẫu `loi-trao-doi-YYYYMMDD-HHMM.txt` với một `Date` cố định; không chứa ký tự lạ.
2. Không sửa `components/doctor/speech-source.js` và không sửa `lib/soniox/transcript-export.js`. Nếu thấy lỗi ở đó, ghi vào phần báo cáo, đừng tự sửa.
3. Chạy `npm run lint`, `npm test`, `npm run build`. Báo đúng kết quả, kể cả khi có test fail.

## 3. Không làm
- Không commit, không push, không tạo PR, không merge.
- Không đọc hay in nội dung `.env`.
- Không thêm thư viện.

## 4. Tiêu chí nghiệm thu
- File test mới chạy được và pass 100%.
- `npm run lint`, `npm test`, `npm run build` đều đạt.
- File test dưới 200 dòng.
