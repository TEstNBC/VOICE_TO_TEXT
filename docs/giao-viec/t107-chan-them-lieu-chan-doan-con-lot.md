# T107: chặn thêm các kiểu liều/chẩn đoán còn lọt ở bộ lọc nháp Claude (chỉ chặn thêm, KHÔNG nới)

## Bối cảnh
T103 (`lib/claude-draft/claude-extra-block-more.js`) đã chặn thêm nhiều kiểu kê/chỉnh thuốc, liều và nhãn chẩn đoán. Reviewer còn thấy các dạng dưới đây vẫn LỌT. Nguyên tắc người dùng đã chốt: bộ lọc nháp Claude **chỉ chặn thêm, không nới**: không được làm cho dòng nào đang bị bỏ trở thành được giữ.

## Việc cần làm (chỉ sửa `lib/claude-draft/claude-extra-block-more.js`, thêm test mới `test/t107-chan-them-con-lot.test.js`)
Hàm nhận văn bản đã bỏ dấu, chữ thường (normalizeNoAccent). Thêm mẫu HẸP để bỏ các dòng sau (kể cả biến thể hoa/thường, có/không dấu):
1. Liều đơn vị khối lượng: "Amoxicillin một gam", "Amoxicillin 1 gam", "Paracetamol hai gam" (thêm `gam` vào đơn vị sau tên thuốc).
2. Số lần dùng sau biệt dược/thuốc trong `EXTRA_DRUGS`: "Thuốc ho Bisolvon 2 lần", "Smecta 3 lần/ngày" (hiện chỉ thuốc T88 nhận diện mới bị bắt dạng "N lần"; đừng đổi danh sách thuốc chung, chỉ xử lý trong tệp này).
3. Viết tắt tần suất có dấu chấm: "b.i.d", "t.i.d", "q.i.d", "q.d", "q.8h".
4. Khoảng cách giờ: "mỗi 8 giờ", "cách mỗi 8 giờ", "8 giờ/lần", "mỗi 6-8 giờ" CHỈ KHI dòng có tên thuốc (để không chặn nhầm triệu chứng như "đau mỗi 8 giờ").
5. "Kháng sinh amoxicillin", "Hạ sốt paracetamol", "Giảm đau ibuprofen" khi có tiền tố gạch/sao ("- - ", "* ", "• ", "1) ") (hiện mẫu neo ở đầu dòng nên bị lọt).
6. Nhãn "Đánh giá:" hoặc "Nhận định:" đứng MỘT MÌNH (không nội dung sau dấu hai chấm).

## KHÔNG ĐƯỢC chặn nhầm (test phải khẳng định các dòng này vẫn được giữ qua bộ lọc đủ luật `sanitizeClaudeDraft`)
"Đang dùng amlodipin", "Theo dõi huyết áp tại nhà", "Đau bụng cách đây 2 giờ", "Cơn đau cách 5 phút", "Nhập viện 3 lần", "Bỏ hút thuốc 2 năm", "Kết quả: glucose 5,6", "Tăng cân 5 kg", "Sỏi thận 3 viên", "Nhịp tim 78", "Đau đầu mỗi 8 giờ" (không có tên thuốc). Đọc `test/t103-claude-chan-them.test.js` để theo phong cách và cách gọi qua bộ lọc đủ luật.

## Phải chứng minh tính chất "tập con"
Kết quả sau thay đổi là tập con dòng của kết quả trước: chỉ THÊM mẫu vào `isClaudeMoreBlocked` (OR thêm), không sửa/xóa mẫu cũ. Viết trong test một so sánh với một danh sách dòng mẫu (cũ vs mới qua `sanitizeClaudeDraft`: mọi dòng bị bỏ bởi bản cũ vẫn bị bỏ). Báo thêm: thử dòng rất dài (60.000 ký tự lặp mẫu) cho mẫu mới chạy dưới 300 ms.

Test liên quan phải đạt nguyên vẹn: `node --test test/t103-*.test.js test/t88*.test.js test/claude-draft*.test.js test/t72-*.test.js` (tìm thêm bằng `git grep -l "claude-extra-block\|sanitizeClaudeDraft" -- test`).

## Ràng buộc (AGENTS.md)
Chỉ dữ liệu giả. Không thêm thư viện, không `console.*`, không ghi log nội dung khám. Mỗi tệp sau khi sửa phải dưới 170 dòng (đếm bằng `awk 'END{print NR}'`), comment tiếng Việt, đầu tệp mới có 1-2 dòng comment nói tệp làm gì. Không sửa tệp test CŨ, không sửa tài liệu (docs/) ngoài brief này, không đổi tệp nào ngoài danh sách trong brief. Không import vòng.

## Tiêu chí nghiệm thu
Chạy và báo kết quả: `npm run lint` đạt; `node --test` trên các tệp test liên quan đạt. Báo danh sách tệp, số dòng trước/sau và điều chưa chắc.
