# T70 B2: trang đồng ý, bộ lọc admin, tài liệu (giao agy)

Đọc `AGENTS.md` và `docs/ke-hoach.md` (mục "Phần B" và "Hợp đồng chung"; Phần A đã xong, đã commit, không sửa tệp Phần A).
- Đọc mã thư viện trong `node_modules/better-auth`, `node_modules/@better-auth/*` khi cần tên hàm chính xác; không đoán. Đọc `node_modules/next/dist/docs/` nếu đụng API Next.
- Không cài gói mới. Không đọc `.env*`. Comment tiếng Việt ở chỗ quan trọng. Mỗi tệp < 200 dòng.
- Trong worktree, test "Thư mục gốc chỉ chứa tệp cấu hình khung bắt buộc" luôn hỏng do tệp `.git`: bỏ qua test đó.

Chỉ làm mục 3, 4, 5, 6 của Phần B, và thêm test cho trang đồng ý vào `test/oauth-dong-y-ui.test.js` (đã có test của B1, giữ nguyên): `components/oauth` không `console`, không `process.env`; form chỉ gửi `accept:false` tự động 1 lần cho người không phải bác sĩ; trang server gọi `verifyOAuthQueryParams`. Không sửa `proxy.js`, `app/login/page.js`.
