# T58: ESLint bắt lỗi quên import, tách hook ghi âm quá dài

## Vì sao
- Ở T57 một file quên `import` mà lint, test, build vẫn lọt, vì ESLint chưa bật `no-undef`.
- `hooks/use-soniox-recorder.js` dài 228 dòng, vượt luật 200 dòng.

## Cần làm
1. `eslint.config.mjs`: bật luật `no-undef` mức `error` cho toàn dự án. Hiện bật lên không có lỗi nào.
2. Thêm test `test/eslint-no-undef.test.js`: dùng API `ESLint` của gói `eslint` sẵn có, `lintText` một đoạn gọi hàm chưa khai báo (filePath giả trong `lib/`) thì phải báo `no-undef`; đoạn đúng thì không báo.
3. Tách helper thuần (không phải React hook) từ `hooks/use-soniox-recorder.js` sang một tệp mới cạnh nó. Tệp gốc giữ nguyên export và hành vi, còn dưới 200 dòng. KHÔNG đổi thứ tự xử lý ghi âm, dừng, dọn micro, hay nội dung thông báo.

## Phạm vi
`eslint.config.mjs`, `hooks/use-soniox-recorder.js`, tệp helper mới trong `hooks/`, `test/eslint-no-undef.test.js`.

## Luật chung cho agy
- Chỉ sửa các tệp nêu ở "Phạm vi". Không định dạng lại code cũ, không xoá tệp.
- KHÔNG gọi codex_delegate. KHÔNG đọc `.env*`. Chỉ dùng dữ liệu giả.
- Comment tiếng Việt ở chỗ quan trọng, tệp dưới 200 dòng, không thêm thư viện, không `console.*`. Giữ kiểu xuống dòng sẵn có.
- Đang chạy trong git worktree: `npm run build` không chạy được (bỏ qua), và test "Thư mục gốc chỉ chứa tệp cấu hình khung bắt buộc" luôn trượt. Mọi test khác phải đạt.
- Báo cáo thật: test nào trượt thì ghi rõ, không sửa test cũ cho đạt nếu brief không cho phép.
- KHÔNG đọc tệp nào trong `node_modules` hay ngoài thư mục đang làm: công cụ đọc sẽ bị từ chối và cả lượt bị huỷ. Cách dùng API: `import { ESLint } from "eslint"; const [r] = await new ESLint().lintText(code, { filePath: "lib/gia.js" })`, xem `r.messages[].ruleId`.
