# T77: siết kiểm nguồn yêu cầu (CSRF) về same-origin và bỏ tên tệp khỏi thông báo lỗi

Nguồn: lượt soát chỉ đọc 25/12/2026. Hai route còn nhận `sec-fetch-site: same-site` trong khi các route khác chỉ nhận `same-origin` hoặc `none`.

## Việc cần làm
1. `lib/soniox/key-service.js` (hàm `validateSonioxKeyRequest`, khoảng dòng 26-33) và `lib/admin/request-validator.js` (hàm `validateAdminMutationHeaders`, khoảng dòng 41): khi header `sec-fetch-site` CÓ mặt thì chỉ nhận `same-origin` hoặc `none`, mọi giá trị khác (kể cả `same-site`, `cross-site`) trả 403 với đúng thông điệp cũ "Yêu cầu bị từ chối do khác nguồn (CSRF).". Header vắng mặt thì giữ hành vi cũ (vẫn kiểm Origin phía dưới). Làm giống `lib/ocr/request-validator.js:23-29`.
2. `lib/ocr/pick-files.js` dòng 14: thông báo lỗi đang ghép `file.name`. Đổi sang "Tệp N" (N tính từ 1 theo vị trí trong danh sách chọn), giống `lib/ocr/read-files-client.js:70`. Không để tên tệp lọt vào thông báo.
3. Test mới `test/csrf-same-origin.test.js` (không sửa test cũ trừ khi một test cũ đang khẳng định `same-site` được nhận, khi đó sửa đúng ca đó và nói rõ): `same-site` bị 403 ở cả hai hàm; `cross-site` vẫn 403; `same-origin`, `none` và vắng header vẫn qua kiểm này; thông báo lỗi của `pick-files` không chứa tên tệp (chạy được hay không tùy cách hàm xuất, đọc mã để chọn cách test).

## Ràng buộc
Chỉ dữ liệu giả. Không thêm thư viện. Mỗi tệp dưới 200 dòng. Không đổi tệp nào ngoài các tệp trên. Comment tiếng Việt.

## Tiêu chí nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt (test `project-layout-rules` lỗi `.git` trong worktree là bình thường). Gây lỗi cố ý (cho `same-site` qua lại) thì test mới phải đỏ.
