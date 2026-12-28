# T95: tách `lib/admin/admin-queries.js` cho dưới 200 dòng (không đổi hành vi)

## Vấn đề
`lib/admin/admin-queries.js` dài 190 dòng, sát luật dưới 200 dòng. Nó chứa truy vấn và các thao tác ghi quản trị người dùng (tạo tài khoản, đổi vai trò, thu hồi phiên).

## Việc cần làm
1. Đọc tệp và nơi dùng (`lib/admin/admin-service.js`, `lib/admin/audit-queries.js`) để chọn ranh giới tách hợp lý: ví dụ giữ truy vấn đọc `queryAdminUsersAndSessions` cùng các hàm phụ dùng chung ở `admin-queries.js`, và đưa các thao tác ghi (`insertManagedUser`, `updateManagedUserRole`, `revokeManagedUserSessions` và hàm phụ chỉ chúng dùng như `deleteUserOAuthRecords`, `isUniqueViolation`) sang `lib/admin/admin-user-mutations.js`. Di chuyển NGUYÊN VĂN từng truy vấn, giao dịch (transaction) và mã lỗi.
2. `admin-queries.js` re-export các hàm đã chuyển (`export { ... } from "./admin-user-mutations.js"`) để `admin-service.js` và `audit-queries.js` KHÔNG phải sửa. Không để import vòng (tệp mutations không được import từ `admin-queries.js`; nếu cần hàm phụ dùng chung thì đặt hàm đó ở tệp mutations hoặc tệp nhỏ thứ ba).
3. Không đổi truy vấn SQL/Drizzle, thứ tự thao tác trong giao dịch, hay kiểm tra quyền.

Chỉ được đổi/tạo đúng: `lib/admin/admin-queries.js`, `lib/admin/admin-user-mutations.js` (và một tệp phụ nhỏ nếu thật sự cần, nêu rõ trong báo cáo).

Test liên quan phải đạt nguyên vẹn: mọi test có nhắc `admin-queries` hoặc `admin-service` (tìm bằng `git grep -l "admin-queries\|admin-service" -- test`), thêm `node --test test/admin-*.test.js`. Nếu test cần cơ sở dữ liệu thì chạy phần không cần DB và nêu rõ phần nào bỏ qua.

## Ràng buộc (AGENTS.md)
Chỉ dữ liệu giả. KHÔNG đổi hành vi: chỉ di chuyển mã, giữ nguyên từng ký tự của hằng số, regex, thông báo lỗi, truy vấn và thứ tự thực hiện. Không thêm thư viện, không `console.*`, không ghi log nội dung khám. Mỗi tệp sau khi tách phải dưới 170 dòng (đếm bằng `awk 'END{print NR}'`). Comment tiếng Việt, đầu tệp mới có 1-2 dòng comment nói tệp làm gì. Không sửa tệp test nào, không sửa tài liệu (docs/), không đổi tệp nào ngoài danh sách trong brief. Không có import vòng.

## Tiêu chí nghiệm thu
Chạy và báo kết quả: `npm run lint` đạt; `node --test` trên các tệp test liên quan đạt, KHÔNG sửa test để cho đạt. Báo danh sách tệp, số dòng trước/sau của từng tệp, và các export giữ nguyên.
