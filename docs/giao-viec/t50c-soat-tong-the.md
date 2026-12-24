# T50c: soát lại tổng thể T50b

Thay đổi chưa commit trên nhánh này (xem `git status --short`, `git diff`) là T50b. Brief gốc: docs/giao-viec/t50b-ha-can-dat-va-lan-truoc.md.

## Việc 1: soát và sửa T50b
- Đọc diff. Tự nghĩ ít nhất 30 câu mới cho mỗi chiều, viết thành test rồi chạy `npm test`:
  - câu thường của bác sĩ phải còn đúng số đo (không được mất so với code cũ);
  - số đích, tham khảo, số cũ phải trống.
- Sửa lỗi tìm được, chỉ trong lib/merge/viet-y-vitals-*.js và viet-y-reference-word.js. Không sửa test cũ. Mỗi file dưới 200 dòng. Regex không backtracking cấp số nhân.

## Việc 2: soát tổng thể dự án, CHỈ GHI BÁO CÁO, không sửa
Đối chiếu AGENTS.md: API key lộ ra trình duyệt, log nội dung khám, kiểm tra quyền "bác sĩ chỉ xem ca của mình", lưu file âm thanh/ảnh xuống đĩa, giao diện 360px, file quá 200 dòng.
Ghi vào docs/99-ghi-chu/2026-12-24-soat-tong-the.md (dưới 100 dòng, bảng: mức độ | file:dòng | lỗi | cách sửa) và thêm một dòng cho nó vào docs/README.md.

## Không được
Đọc file .env, thêm thư viện, định dạng lại code cũ, commit, push.

## Lượt 2 (sau soát)
`npm test` còn 3 test trượt: `T47 lời kể quanh số đo` (câu "... lần trước"), `T50c chiều 1` và `T50c chiều 2` (vd "Tay trái: Nhịp tim 84 tham khảo"). Sửa CODE cho đạt cả ba; không sửa test cũ (T47). Test do bạn viết chỉ được đổi nếu kỳ vọng sai với nguyên tắc, và phải nêu lý do trong báo cáo. Không làm lại Việc 2. Xong khi `npm test`, lint, build đạt hết.
