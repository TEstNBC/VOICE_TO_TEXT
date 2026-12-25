# T70 B1: proxy và trang đăng nhập (giao agy)

Đọc `AGENTS.md` và `docs/ke-hoach.md` (mục "Phần B" và "Hợp đồng chung"; Phần A đã xong, đã commit, không sửa tệp Phần A).
- Đọc mã thư viện trong `node_modules/better-auth`, `node_modules/@better-auth/*` khi cần tên hàm chính xác; không đoán. Đọc `node_modules/next/dist/docs/` nếu đụng API Next.
- Không cài gói mới. Không đọc `.env*`. Comment tiếng Việt ở chỗ quan trọng. Mỗi tệp < 200 dòng.
- Trong worktree, test "Thư mục gốc chỉ chứa tệp cấu hình khung bắt buộc" luôn hỏng do tệp `.git`: bỏ qua test đó.

Chỉ làm mục 1, 2 của Phần B, cùng phần test tương ứng trong `test/oauth-dong-y-ui.test.js` (proxy cho qua `/.well-known/oauth-protected-resource`, `/api/auth/oauth2/authorize`, vẫn chặn `/oauth/dong-y` khi không cookie; login gửi `oauth_query` và chỉ chuyển trang theo `url` tương đối hoặc `https:`). Không làm mục 3-7.
