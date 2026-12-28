# T88 vòng sửa 1: soát cặp như main rồi mới chặn thêm, chặn dòng số dài làm treo

Nhánh `t88-chan-them-nhap-claude` (đã có code T88). Reviewer trả lại vì một lỗi NẶNG. Chỉ sửa đúng các mục dưới. Không chạy lệnh terminal, chỉ sửa file.

## Lỗi 1 (NẶNG): `sanitizeClaudeDraft` bị nới so với main
- `lib/claude-draft/draft-format.js` hàm `filterBlockLines` chỉ soát cặp giữa các dòng còn `kept`.
- Bây giờ `filterSingleLine` bỏ thêm dòng B (mẫu T88) ngay từ đầu, nên cặp (A, B) không được soát nữa và dòng A lọt. Main thì bỏ cả A và B.
- Ví dụ (mỗi dòng có `[Nguồn: ghi âm]`, đặt trong ô 2(a)), main bỏ cả hai dòng, nhánh hiện giữ dòng đầu:
  - `SĐT 0912` / `345678 KL: viêm phổi`
  - `Liên hệ 0912 345` / `678 tăng amlodipin`
  - `CCCD 001203` / `004567 Td viêm họng`
  - `Bệnh nhân Nguyễn` / `Văn An, KL viêm phổi`
  - `Amoxicillin` / `500mg Td: viêm họng`
  - 3 dòng `Ho khan 3 ngày` / `KL viêm phổi, gọi 0912` / `345 678`: main giữ dòng 1, bỏ dòng 2 và 3; nhánh hiện lọt dòng 3.

Cách sửa:
1. Trong `lib/claude-draft/draft-line-filter.js`, tách `filterSingleLine` thành:
   - `export function filterSingleLineBase(line, blockKey = "")`: đúng các luật cũ như trên main, KHÔNG có dòng `isClaudeExtraBlocked`.
   - `filterSingleLine(line, blockKey)` giữ tên và kết quả như hiện nay: gọi `filterSingleLineBase`; nếu khác null và khớp `isClaudeExtraBlocked` thì trả null.
   - Thêm `export function isExtraBlockedLine(maskedLine)`, trả true nếu `isClaudeExtraBlocked(normalizeNoAccent(stripBulletAndSource(unifyDigitDashes(maskedLine.normalize("NFKC")))))`.
2. Trong `draft-format.js` `filterBlockLines`:
   - Bước 1 dùng `filterSingleLineBase`.
   - Bước 2 soát cặp `isJoinedPairBlocked` trên các dòng `kept` của bước 1, giống hệt main.
   - Bước 3: mọi dòng còn `kept` mà `isExtraBlockedLine(text)` thì đổi thành `dropped`.
   - Như vậy tập dòng giữ lại luôn là tập con của main.
   - Dòng 34 (`filterSingleLine(normalized)`) giữ nguyên.

## Lỗi 2 (NẶNG, có từ trước): dòng nhiều chữ số làm treo máy chủ
- Một dòng 60 000 chữ số mất khoảng 16 giây do `lib/claude-draft/claude-rx-patterns.js`:
  - `DOSE_AMOUNT_UNIT_RE` (dòng 12): `\d+(?:[.,/]\d+)?` không có mốc đầu, nên chậm theo bình phương.
  - `DOSE_FREQUENCY_RE` (dòng 16): phần `(?:\d+|…)\s*lan`.
- Sửa: thêm `(?<!\d)` ngay trước `\d+` ở cả hai chỗ đó (chỉ những `\d+` đứng đầu một lựa chọn). Không đổi gì khác. `amlodipine5mg`, `1.5mg`, `2 lần/ngày` vẫn phải khớp.

## Test (thêm vào `test/claude-draft-chan-them.test.js`)
- Mỗi ví dụ của Lỗi 1, gọi qua `sanitizeClaudeDraft` (xem các test cũ để biết cách gọi và cách đặt khung): dòng nào main bỏ thì nhánh cũng bỏ.
- Một dòng `"1".repeat(60000)` qua `filterSingleLine` chạy < 1000 ms. Một dòng `"Ho " + "1".repeat(60000) + " lần/ngày"` cũng < 1000 ms.
- `Amlodipine5mg`, `Amoxicillin 1.5mg`, `Paracetamol 2 lần/ngày` vẫn bị bỏ.
- Nếu tệp test vượt 200 dòng thì tạo thêm `test/claude-draft-chan-them-cap.test.js`.

## Tài liệu
- Trong `docs/02-ky-thuat/dinh-dang-nhap-claude.md`, mục "Chặn thêm (T88…)", thêm 1 câu: "Soát cặp 2 dòng chạy trên kết quả của luật cũ như trước T88, rồi mới bỏ thêm dòng khớp mẫu T88."
- Thêm 1 gạch đầu dòng: "Dòng thuốc đã dùng có động từ chỉnh thuốc (`Tự ngưng amlodipin`) và nhãn `TD`/`T/d` (kể cả nghĩa theo dõi) cũng bị bỏ: Claude chỉ ghi tên thuốc đang dùng, ghi `Theo dõi` đầy đủ."

## Giới hạn
- Chỉ sửa: `lib/claude-draft/draft-line-filter.js`, `lib/claude-draft/draft-format.js`, `lib/claude-draft/claude-rx-patterns.js`, test, tài liệu trên.
- Không sửa `lib/merge/**`. Mọi tệp < 200 dòng. Comment tiếng Việt ở chỗ quan trọng. Không `console.*`.
- Không đọc `.env*`.
