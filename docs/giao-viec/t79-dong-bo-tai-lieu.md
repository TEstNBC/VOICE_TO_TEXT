# T79: sửa tài liệu lệch với mã (chỉ sửa chữ, không đổi code)

Nguồn: lượt soát chỉ đọc 25/12/2026. Mỗi chỗ sửa phải ĐỐI CHIẾU lại với mã thật trước khi viết, không chép theo báo cáo.

## Việc cần làm
1. `README.md` (gốc): dòng `npm run db:push` đang nói "tạo 5 bảng"; thực tế `lib/db/schema.js` có 9 bảng (đếm `pgTable(`), sửa số và liệt kê tên bảng theo mã. Thêm 1 câu: ngoại lệ lưu trữ gồm `handwriting_note` và `case_source_temp`, xem `AGENTS.md`. Danh sách API route (khoảng dòng 57) thiếu các route trong `app/api/`; bổ sung theo `git ls-files 'app/api/**/route.js'`. Danh sách script (khoảng dòng 71) thiếu `xoa-nguon-tam.mjs`, `giao-viec-chuoi.mjs`, `giao-viec-tu-chuyen.mjs`, `thu-a4-that.mjs`; bổ sung hoặc trỏ sang `scripts/README.md`. Mục cấu hình/§4: thêm các biến `AI_API_ENABLED`, `AGENT_CHAIN_ENABLED`, `AGENT_CHAIN_MOCK`, `TEMP_SOURCE_KEY`, `TEMP_SOURCE_TTL_MINUTES` theo `.env.example` (chỉ tên và ý nghĩa, không giá trị), kèm lưu ý AI chỉ chạy khi `AI_API_ENABLED=true` hoặc `DEMO_MODE=true` (đọc `lib/ai/ai-api-mode.js` để viết đúng).
2. `scripts/README.md`: thêm 3 script còn thiếu (đọc đầu mỗi script để mô tả đúng).
3. `docs/04-van-hanh/trien-khai-vps.md`: bảng biến môi trường thiếu `AI_API_ENABLED`, thêm 1 dòng.
4. `docs/02-ky-thuat/bao-mat-va-rui-ro.md`: chỉ sửa 3 chỗ: dòng "Cập nhật" ghi ngày hôm nay (25/12/2026); câu "Chưa lưu ca khám vào database" (khoảng dòng 79) thêm "trừ 2 ngoại lệ trong AGENTS.md"; câu "Không lưu file âm thanh" (khoảng dòng 37) nói rõ là âm thanh, kèm ghi chú ảnh và lời thoại có thể lưu mã hóa tối đa 72 giờ theo ngoại lệ 2.
5. `docs/README.md` dòng mô tả `nhat-ky.md`: đổi "T0..T23" thành "T0.." (hoặc "lũy kế các hạng mục đã xong").
6. `docs/nhat-ky.md`: câu về `asset-placement.md` còn câu cấm lưu ảnh (khoảng dòng 250) thêm "(đã sửa)", sau khi mở `.claude/rules/docs/asset-placement.md` xác nhận đã nhắc ngoại lệ 2. Thêm 1 mục nhật ký T77, T78, T79 NGẮN cho riêng T79 ở cuối tệp (ngày, nhánh, tệp đã sửa).

## KHÔNG làm (cần người quyết)
`docs/ke-hoach.md`, `docs/04-van-hanh/huong-dan-khoi-tao.md`, các ô checklist `[ ]` trong `bao-mat-va-rui-ro.md`, câu pm2/systemd, `docs/99-ghi-chu/*`.

## Ràng buộc
Chỉ dữ liệu giả, không ghi khóa hay mật khẩu. Mỗi tệp tài liệu mới dưới 200 dòng (tệp cũ dài thì đừng làm dài thêm quá mức). Không đổi code.

## Tiêu chí nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt (test `project-layout-rules` lỗi `.git` trong worktree là bình thường). Mọi tên lệnh, tên tệp, tên biến vừa viết đều tồn tại thật.
