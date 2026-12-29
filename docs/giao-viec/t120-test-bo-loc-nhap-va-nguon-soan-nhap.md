# T120: Test trực tiếp cho bộ lọc nháp Claude và nguồn soạn nháp

Mục tiêu: 4 module quan trọng chưa có test trực tiếp (chỉ được test gián tiếp). Viết test, KHÔNG sửa mã nguồn.
Nếu phát hiện lỗi thật trong mã, DỪNG và báo (không tự sửa).

## Luật chung
- Chỉ dữ liệu giả (CA-001...), không đọc `.env*`, không thêm thư viện, không `console.*`.
- Mỗi tệp test < 200 dòng, comment tiếng Việt, dùng `node:test`, mốc ngày 2099, fetch giả.
- Chỉ THÊM tệp test mới; không sửa tệp nào khác trong `lib/`, `app/`, `hooks/`, `components/`.

## Phần A: bộ lọc nháp Claude (`test/t120-claude-draft-guards.test.js`)
- `lib/claude-draft/underscore-guard.js`: `isBlockedAsUnderscoreSpace`, `isPairBlockedAsUnderscoreSpace`,
  `isItemBlockedAsUnderscoreSpace`, `applyUnderscoreGuard` (chặn dòng lách bằng "_" thay dấu cách; dòng không có "_" thì không đổi; nội dung giữ lại không bị đổi).
- `lib/claude-draft/drop-blocked-pairs.js`: `isRelaxedLine`, `dropBlockedPairs` (cặp bị chặn có dòng nới `relaxed` thì chỉ bỏ dòng được nới rồi soát lại; cặp không nới thì bỏ cả hai; khung `skeleton` không bị bỏ; cặp không liền nhau không xét).
- Xem cách test cũ dựng entries: `test/claude-draft-chan-them*.test.js`, `test/claude-draft-vong-1*.test.js`.

## Phần B: nguồn soạn nháp và lớp gọi OpenAI (`test/t120-draft-sources.test.js`, `test/t120-openai-chat.test.js`)
- `lib/draft-providers/draft-sources.js` `collectDraftSources`: lời thoại cắt đúng `DRAFT_MAX_TRANSCRIPT_CHARS` + cảnh báo; PDF/MIME lạ bị bỏ + cảnh báo; quá `DRAFT_MAX_IMAGES` hoặc `DRAFT_MAX_IMAGE_BYTES` bị bỏ + cảnh báo; thứ tự theo `seq`; tệp rỗng bị bỏ qua; lỗi của kho (ví dụ ca của bác sĩ khác) được trả nguyên, không lộ nội dung. Đồ dùng: `test/t116-helpers.js`, `test/mcp-helpers.js`.
- `lib/draft-providers/adapters/openai-chat.js` `callOpenAiChat`: có khóa thì có header `Authorization: Bearer`, không khóa thì KHÔNG có header; `system` tạo tin nhắn vai "system" riêng, không truyền thì không có; ảnh thành `data:` URL base64; `max_tokens = maxTokens + headroom`; `redirect:"error"`; phản hồi trống → `reason:"empty"`; `finish_reason:"length"` có chữ → `truncated:true`, không chữ → `too_long`; HTTP lỗi và ngoại lệ → 502 chỉ có mã `reason`, KHÔNG chứa thân phản hồi, khóa, địa chỉ.

## Nghiệm thu
`npx eslint` sạch cho tệp mới, từng tệp test đạt, `npm test` không đỏ thêm (chỉ chấp nhận 1 lỗi `.git` của `project-layout-rules` trong worktree), `npm run build` đạt.
Lỗi cố ý trên BẢN SAO mã nguồn phải làm ít nhất một test đỏ (kiểm sức mạnh test).
