# T97: tách `lib/word-export/viet-y-pi-segments.js` cho dưới 200 dòng (không đổi hành vi)

## Vấn đề
`lib/word-export/viet-y-pi-segments.js` dài 188 dòng, sát luật dưới 200 dòng.

## Việc cần làm
1. Tạo `lib/word-export/viet-y-pi-columns.js` chứa phần đọc 5 cột của một đoạn kinh: `stripSegmentHeader`, `extractFirstPipedCell`, `parsePipedSegment`, `parseUnpipedSegment`, `parsePiSegmentColumns` cùng các hằng/hàm chỉ chúng dùng (`COLUMN_LABEL_PATTERNS`, `NOT_NEXT_FIELD_LABEL`, `PLAIN_VALUE_TOKEN`, `VALUE_PATTERN`, `buildFieldValueRegex`, `NO_PIPE_COLUMN_PATTERNS`, `LEADING_PARENS_RE`, `LEADING_COLON_RE`...). Hằng dùng ở CẢ HAI tệp thì định nghĩa ở một nơi và `export`/import, KHÔNG nhân đôi giá trị, và KHÔNG tạo import vòng (tệp mới không được import ngược `viet-y-pi-segments.js`; nếu cần thì để hằng chung ở tệp mới).
2. Trong `viet-y-pi-segments.js` giữ `extractPiSegmentsByMeridian` cùng phần tách đoạn theo kinh, và thêm `export { parsePiSegmentColumns } from "./viet-y-pi-columns.js";` để `lib/word-export/viet-y-draft-parser.js` (đang import `extractPiSegmentsByMeridian, parsePiSegmentColumns`) KHÔNG phải sửa.
3. Không đổi logic, regex, thứ tự thử mẫu hay chuỗi "[trống]".

Chỉ được đổi/tạo đúng 2 tệp: `lib/word-export/viet-y-pi-segments.js` và `lib/word-export/viet-y-pi-columns.js`.

Test liên quan phải đạt nguyên vẹn: `node --test test/viet-y-*.test.js test/word-export*.test.js`.

## Ràng buộc (AGENTS.md)
Chỉ dữ liệu giả. KHÔNG đổi hành vi: chỉ di chuyển mã, giữ nguyên từng ký tự của hằng số, regex, thông báo lỗi và thứ tự thực hiện. Không thêm thư viện, không `console.*`, không ghi log nội dung khám. Mỗi tệp sau khi tách phải dưới 170 dòng (đếm bằng `awk 'END{print NR}'`). Comment tiếng Việt, đầu tệp mới có 1-2 dòng comment nói tệp làm gì. Không sửa tệp test nào, không sửa tài liệu (docs/), không đổi tệp nào ngoài danh sách trong brief. Không có import vòng.

## Tiêu chí nghiệm thu
Chạy và báo kết quả: `npm run lint` đạt; `node --test` trên các tệp test liên quan đạt, KHÔNG sửa test để cho đạt. Báo danh sách tệp, số dòng trước/sau của từng tệp, và các export giữ nguyên.
