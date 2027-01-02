# T141: số nghe được không bị ẩn trên màn nhỏ

Lỗi (có trên `main` từ T164): dưới 1024px khối "Số đo" thu gọn sẵn. Khi lời nói có số đo, hai đề xuất "Dùng số này" nằm trong phần bị ẩn, khối vẫn ghi "Chưa nhập". Bác sĩ dễ duyệt ca mà thiếu huyết áp. Cảnh báo số lệch giữa các nguồn cũng bị ẩn theo.

Sửa trực tiếp các tệp dưới đây, không giao tác vụ chạy nền, không sửa `test/`, `docs/`, không thêm thư viện, không commit.

1. Tệp mới `lib/measures/panel-status.js`, hàm thuần
   `export function getMeasuresPanelStatus({ pendingCount = 0, conflictCount = 0, hasAny = false } = {})` trả về `{ statusText, needsAttention }`:
   - `pendingCount > 0`: "Chờ xác nhận số nghe được", `needsAttention` đúng.
   - không có số chờ nhưng `conflictCount > 0`: "Đang có số lệch", `needsAttention` đúng.
   - còn lại: `hasAny` thì "Đã có số", không thì "Chưa nhập"; `needsAttention` sai.
   (Chữ bắt đầu bằng "Chờ", "Đang" để `getSourceStatusToneClass` tô màu cam.)
2. `components/doctor/measures-panel.js`: gọi hàm trên với `visibleSuggestions.length`, `conflicts.length`, `hasAnyMeasure(measures)`; truyền `statusText={status.statusText}` và `forceOpen={status.needsAttention}` cho `SourceCard`. Giữ `collapsible`.
3. `components/ui/source-card.js`:
   - Khi `forceOpen` đúng mà `isOpen` còn sai thì đặt `isOpen` thành đúng ngay trong lúc render: `if (forceOpen && !isOpen) setIsOpen(true);`. Nhờ vậy bác sĩ bấm "Dùng số này" xong khối vẫn mở, tiêu điểm không rơi vào ô đang ẩn. Comment tiếng Việt giải thích.
   - Nút Mở/Thu gọn thêm `aria-label` gồm chữ đang hiện và tên khối, ví dụ "Mở mục Số đo", "Thu gọn mục Số đo", để ba nút không trùng tên.
   - Chữ trạng thái: bỏ `whitespace-nowrap`, thêm `text-right` để chữ dài xuống dòng được; cột phải (thẻ bọc trạng thái và nút) thêm `max-w-[45%]`.
   - Giữ nguyên các chuỗi `"hidden lg:contents"`, `aria-expanded={isOpen || forceOpen}`, `disabled={forceOpen}`.

Giới hạn: mỗi tệp dưới 200 dòng. Không đổi cách ghép nháp, cách đọc số, hay giao diện từ 1024px.

Tiêu chí: `npm run lint` 0 lỗi, `npm test` 0 hỏng (có `test/t141-so-do-cho-xac-nhan.test.js`). `npm run build` lỗi trong thư mục này vì `node_modules` là liên kết, không phải sửa.
